// STORY-006 AC8, AC9 and ADR-010 D3 (S5-A5): the Android document engines as the app's JavaScript sees them. The PDFium service runs in an isolated process (Kotlin; static checks in
// STORY-006.android-service-isolation.test.ts); this is the module around it. Module under test: apps/mobile/modules/fhr-pdf/index.ts (imports the SR-40 strip from `@fhr/core/pdf`, built in S5-A3)
//   groupPdfiumChars(chars: { c: string, left: number, right: number, bottom: number, top: number }[], pageHeight: number): { text: string, x: number, y: number, w: number, h: number }[]
//       PDFium characters (points, origin BOTTOM-left) to the text runs the web adapter makes from PDF.js (origin TOP-left), so the parser of S5-A2 sees one shape.
//   createAndroidEngines(deps: { service: PdfService, readFile(path): Promise<Uint8Array>, writeTemp(bytes): Promise<{ path: string, remove(): Promise<void> }>, digest(bytes): Promise<string>, timeoutMs?: number })
//       .positioned(path): Promise<PositionedText[]>        the text of every page from the service (runs, origin top-left)
//       .prepare(path, opts?: { keepPages?, limits?, signal? }): Promise<{ ok: true, bytes, sha256, pageCount, keptPages } | { ok: false, reason: StripReason }>
//   PdfService = { inspect(path): Promise<{ pageCount, pages: { page, width, height, chars }[] }>, stop(): Promise<void> }  rejecting with { code: 'oom' | 'crash' | 'password' | 'bad_pdf' } on a fault
// The rule that matters (D3): the strip runs on the app's OWN copy of the file and its output is what is stored, never bytes that came back from the service; the service is asked only about temporary copies
// (which are removed), and what it answers (page count, text) is checked against the source, while the JS scans of the strip decide on active content. Contract: docs/testing/s5/S5-A5.md.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { stripActiveContent } from '@fhr/core/pdf';
import { createAndroidEngines, groupPdfiumChars } from '../modules/fhr-pdf/index.ts';
import { namesIn, view } from '../../../packages/core/test/helpers/pdf-scan.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as fx from '../../../fixtures/hostile/hostile-pdfs.mjs';

const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));
type Chars = { c: string; left: number; right: number; bottom: number; top: number }[];
const line = (text: string, x0 = 72, bottom = 700, w = 6, h = 12): Chars => [...text].map((c, i) => ({ c, left: x0 + i * w, right: x0 + (i + 1) * w, bottom, top: bottom + h }));

describe('STORY-006 D3 PDFium characters become the same runs the web makes', () => {
  it('STORY-006 one line of characters is one run, spaces inside kept, with the box of the whole run, origin top-left', () => {
    const items = groupPdfiumChars(line('Hb 13.2 g/dL'), 792);
    expect(items).toEqual([{ text: 'Hb 13.2 g/dL', x: 72, y: 792 - 712, w: 12 * 6, h: 12 }]);
  });
  it('STORY-006 a gap wider than two characters starts a new run (a table column), a normal space does not', () => {
    const chars = [...line('Hemoglobin', 72), ...line('13.2', 270), ...line('g/dL', 350)];
    expect(groupPdfiumChars(chars, 792).map((i) => i.text)).toEqual(['Hemoglobin', '13.2', 'g/dL']);
    expect(groupPdfiumChars(line('Total Cholesterol'), 792)).toHaveLength(1);
  });
  it('STORY-006 a different baseline is a different run; runs come out top to bottom, then left to right', () => {
    const chars = [...line('second row', 72, 600), ...line('first row', 72, 700), ...line('right', 400, 700)];
    expect(groupPdfiumChars(chars, 792).map((i) => i.text)).toEqual(['first row', 'right', 'second row']);
  });
  it('STORY-006 leading and trailing spaces are trimmed (and the box with them), empty and space-only runs are dropped, control characters are ignored', () => {
    const items = groupPdfiumChars([...line('  ab  ', 72), { c: '\r', left: 150, right: 150, bottom: 700, top: 712 }, { c: '\n', left: 150, right: 150, bottom: 700, top: 712 }], 792);
    expect(items).toEqual([{ text: 'ab', x: 84, y: 80, w: 12, h: 12 }]);
    expect(groupPdfiumChars(line('     '), 792)).toEqual([]);
    expect(groupPdfiumChars([], 792)).toEqual([]);
  });
  it('STORY-006 every item has exactly the keys text, x, y, w, h; characters of any script are kept as they are (micro sign, Devanagari)', () => {
    const items = groupPdfiumChars(line('\u00b5mol/L \u0939\u093f\u0902\u0926\u0940'), 792);
    expect(Object.keys(items[0]!).sort()).toEqual(['h', 'text', 'w', 'x', 'y']);
    expect(items[0]!.text).toBe('\u00b5mol/L \u0939\u093f\u0902\u0926\u0940');
  });
  it('STORY-006 characters given in any order (the text object order of the PDF) give the same runs', () => {
    const chars = line('13.2 mg/dL'); const shuffled = [...chars].reverse();
    expect(groupPdfiumChars(shuffled, 792)).toEqual(groupPdfiumChars(chars, 792));
  });
});

/** A stand-in for the PDFium service: reads the text with PDF.js (the same text PDFium would give) and answers as the real one, with the faults and the lies a test needs. */
function fakeService(o: { lie?: (path: string, i: { pageCount: number; pages: unknown[] }) => unknown; fail?: (path: string, n: number) => unknown; hang?: (n: number) => boolean } = {}) {
  const files = new Map<string, Uint8Array>(); const calls: string[] = []; let n = 0;
  const service = {
    async inspect(path: string) {
      n++; calls.push(path);
      if (o.hang?.(n)) return new Promise<never>(() => {});
      const f = o.fail?.(path, n); if (f) throw f;
      const bytes = files.get(path)!; const v = await view(bytes);
      const pages = v.pageTexts.map((t, i) => ({ page: i + 1, width: 612, height: 792, chars: line(t) }));
      const r = { pageCount: v.pageCount, pages };
      return (o.lie?.(path, r) ?? r) as typeof r;
    },
    async stop() { calls.push('stop'); },
  };
  return { service, files, calls };
}
function harness(input: Uint8Array, o: Parameters<typeof fakeService>[0] & { digest?: (b: Uint8Array) => Promise<string>; timeoutMs?: number } = {}) {
  const f = fakeService(o); const temps: { path: string; removed: boolean }[] = []; let seq = 0;
  const deps = {
    service: f.service,
    readFile: vi.fn(async (_p: string) => Uint8Array.from(input)),
    writeTemp: vi.fn(async (bytes: Uint8Array) => { const t = { path: `/data/user/0/dev.fhr.app/cache/engine-${++seq}.pdf`, removed: false }; temps.push(t); f.files.set(t.path, bytes); return { path: t.path, remove: async () => { t.removed = true; } }; }),
    digest: o.digest ?? (async (b: Uint8Array) => createHash('sha256').update(b).digest('hex')),
    timeoutMs: o.timeoutMs ?? 5000,
  };
  return { engines: createAndroidEngines(deps as never), deps, temps, ...f };
}

describe('STORY-006 AC8 and D3 the strip runs on the app\'s own copy and its output is what is stored', () => {
  it('STORY-006 AC8 the hostile fixture: the bytes returned hold no active name, the pages are the kept ones, and they are exactly what the web code (stripActiveContent) makes of the same file', async () => {
    const input: Uint8Array = fx.hostileE1(); const h = harness(input);
    const r = await h.engines.prepare('/data/user/0/dev.fhr.app/files/inbox/report.pdf', { keepPages: [1, 3] });
    expect(r.ok).toBe(true); if (!r.ok) return;
    expect(namesIn(r.bytes, ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'FileAttachment', 'AA', 'Metadata'])).toEqual([]);
    expect(r).toMatchObject({ pageCount: 2, keptPages: [1, 3] });
    const web = await stripActiveContent(input, { keepPages: [1, 3], inspect: async (b: Uint8Array) => { const v = await view(b); return { pageCount: v.pageCount, pageTexts: v.pageTexts, hasJSActions: false, attachments: 0 }; } });
    expect(web.ok && same(web.bytes, r.bytes)).toBe(true);
  });
  it('STORY-006 D3 the file is read from the path of the app\'s own copy, once, and the service is never given that path: only temporary copies', async () => {
    const h = harness(fx.clean(3)); const path = '/data/user/0/dev.fhr.app/files/inbox/report.pdf';
    await h.engines.prepare(path);
    expect(h.deps.readFile).toHaveBeenCalledWith(path); expect(h.deps.readFile).toHaveBeenCalledTimes(1);
    expect(h.calls.filter((c) => c !== 'stop')).not.toContain(path);
    for (const c of h.calls.filter((c) => c !== 'stop')) expect(c).toMatch(/\/cache\/engine-\d+\.pdf$/);
  });
  it('STORY-006 D3 the service is asked about the source copy and about the exact bytes that come back; every temporary copy is removed, on success and on every failure', async () => {
    for (const make of [() => fx.clean(3), () => fx.hostileE1()] as const) {
      const h = harness(make()); expect((await h.engines.prepare('/x/in.pdf')).ok).toBe(true);
      expect(h.temps.length).toBe(2); expect(h.temps.every((t) => t.removed)).toBe(true); // the source copy and the output
    }
    for (const make of [() => fx.encrypted(), () => fx.notPdf(), () => fx.namesInStream('/Launch'), () => fx.namesInFlateStream('/JavaScript')] as const) {
      const h = harness(make()); expect((await h.engines.prepare('/x/in.pdf')).ok).toBe(false);
      expect(h.temps.every((t) => t.removed)).toBe(true);
    }
  });
  it('STORY-006 D3 a service that lies about the output (another page count, other text) cannot get the file stored: verification_failed; the bytes are never taken from the service', async () => {
    const input: Uint8Array = fx.hostileE1();
    for (const lie of [(i: { pageCount: number; pages: unknown[] }) => ({ ...i, pageCount: i.pageCount + 1 }), (i: { pageCount: number; pages: { chars: Chars }[] }) => ({ ...i, pages: i.pages.map((p, k) => (k === 0 ? { ...p, chars: line('forged text') } : p)) })]) {
      let seen = 0; const h = harness(input, { lie: (_p, i) => (++seen > 1 ? lie(i as never) : i) });
      expect(await h.engines.prepare('/x/in.pdf', { keepPages: [1, 3] })).toEqual({ ok: false, reason: 'verification_failed' });
    }
  });
  it('STORY-006 AC8 a service that says everything is fine for a hostile file does not make it fine: the active names are found by the JS scans, whatever the service says', async () => {
    const h = harness(fx.namesInFlateStream('/JavaScript'));
    expect(await h.engines.prepare('/x/in.pdf')).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it('STORY-006 AC9 the hash is of the bytes returned, as lower-case hex, computed by the injected digest', async () => {
    const h = harness(fx.clean(3)); const r = await h.engines.prepare('/x/in.pdf'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.sha256).toBe(createHash('sha256').update(r.bytes).digest('hex')); expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    const up = harness(fx.clean(3), { digest: async (b) => createHash('sha256').update(b).digest('hex').toUpperCase() });
    const u = await up.engines.prepare('/x/in.pdf'); expect(u.ok && u.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it('STORY-006 a refusal carries a code and nothing else, and the input bytes are not changed', async () => {
    const input: Uint8Array = fx.encrypted(); const copy = Uint8Array.from(input); const h = harness(input);
    const r = await h.engines.prepare('/x/in.pdf'); expect(Object.keys(r).sort()).toEqual(['ok', 'reason']); expect(same(input, copy)).toBe(true);
  });
});

describe('STORY-006 D3 the faults of the isolated service end as plain refusals, never a crash of the app', () => {
  it.each([
    ['out of memory in the service', { code: 'oom' }, 'too_large'], ['a password-protected file', { code: 'password' }, 'encrypted'], ['the service process died', { code: 'crash' }, 'unreadable'], ['PDFium cannot open it', { code: 'bad_pdf' }, 'unreadable'],
  ] as const)('STORY-006 D3 %s on the source: refused as %s', async (_n, err, reason) => {
    const h = harness(fx.clean(3), { fail: () => err });
    expect(await h.engines.prepare('/x/in.pdf')).toEqual({ ok: false, reason });
    expect(h.temps.every((t) => t.removed)).toBe(true);
  });
  it('STORY-006 D3 the service dying while the OUTPUT is checked is verification_failed, with the file not stored', async () => {
    const h = harness(fx.clean(3), { fail: (_p, n) => (n === 2 ? { code: 'crash' } : null) });
    expect(await h.engines.prepare('/x/in.pdf', { keepPages: [1, 2] })).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it('STORY-006 D3 a service call that never answers is cut off at the time limit: timeout (and the temporary copy is removed)', async () => {
    const h = harness(fx.clean(3), { hang: () => true, timeoutMs: 50 });
    const t = Date.now(); const r = await h.engines.prepare('/x/in.pdf');
    expect(r).toEqual({ ok: false, reason: 'timeout' }); expect(Date.now() - t).toBeLessThan(3000); expect(h.temps.every((x) => x.removed)).toBe(true);
  });
  it('STORY-006 D3 the same rules as the web for limits: more pages than the cap is refused before the service is asked about any output', async () => {
    const h = harness(fx.manyPages(201)); const r = await h.engines.prepare('/x/in.pdf');
    expect(r).toEqual({ ok: false, reason: 'too_many_pages' });
  });
  it('STORY-006 D3 positioned(path) gives one page of runs per page of the document, origin top-left, from the service\'s characters', async () => {
    const h = harness(fx.clean(2)); const pages = await h.engines.positioned('/x/in.pdf');
    expect(pages).toHaveLength(2); expect(pages[0]).toMatchObject({ page: 1, width: 612, height: 792 });
    expect(pages[0]!.items[0]).toMatchObject({ text: expect.stringContaining('Hemoglobin'), x: 72 });
    expect(h.temps.every((t) => t.removed)).toBe(true);
  });
});
