// STORY-006 AC8 and AC9 (SR-40), STORY-007 (the canary of a removed page), ADR-010 D1 steps 1 to 6 (S5-A3): the strip function of core, bytes in and bytes out, no I/O.
// Module under test: packages/core/src/pdf/strip.ts
//   stripActiveContent(input: Uint8Array, opts: { inspect: Inspect, keepPages?: number[] /* 1-based, ascending, default all */, limits?: Partial<Limits>, signal?: AbortSignal }) -> Promise<StripResult>   (never throws)
//   Inspect = (bytes) => Promise<{ pageCount, pageTexts: string[], hasJSActions: boolean, attachments: number }>   the engine's own view (PDF.js on the web), supplied by the app
//   Limits = { maxPages, maxObjects, maxInputBytes, maxInflatedBytes, timeoutMs };  DEFAULT_LIMITS.maxPages is 200 (ADR-010 interim)
//   StripResult = { ok: true, bytes, pageCount, keptPages } | { ok: false, reason: 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages' }  and nothing else
// Contract: docs/testing/s5/S5-A3.md. Synthetic fixtures only, built by fixtures/hostile/hostile-pdfs.mjs. The test looks at the output with its own scanner and with PDF.js; it does not trust the module's own checks.
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, stripActiveContent } from '../src/pdf/strip.ts';
import { ACTIVE_NAMES, DROPPED_KEYS, containsBytes, count, inspect, namesIn, stringsIn, view } from './helpers/pdf-scan.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as fx from '../../../fixtures/hostile/hostile-pdfs.mjs';

const E1: Uint8Array = fx.hostileE1();
const strip = (b: Uint8Array, o: Record<string, unknown> = {}) => stripActiveContent(b, { inspect, ...o } as never);
const ok = async (b: Uint8Array, o: Record<string, unknown> = {}) => { const r = await strip(b, o); if (!r.ok) throw new Error(`refused: ${r.reason}`); return r; };
const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

describe('STORY-006 AC8 the output of the hostile fixture has none of the active objects, and the kept pages are unchanged', () => {
  it('STORY-006 AC8 pages 1 and 3 are kept, page 2 is dropped', async () => {
    const r = await ok(E1, { keepPages: [1, 3] });
    expect(r.pageCount).toBe(2);
    expect(r.keptPages).toEqual([1, 3]);
    expect(Object.keys(r).sort()).toEqual(['bytes', 'keptPages', 'ok', 'pageCount']);
  });

  it('STORY-006 AC8 no active name survives anywhere: not in the file, not in any inflated stream, also written with #xx escapes', async () => {
    const r = await ok(E1, { keepPages: [1, 3] });
    expect(namesIn(E1, ACTIVE_NAMES).length, 'the fixture really has them').toBeGreaterThanOrEqual(10);
    expect(namesIn(r.bytes, ACTIVE_NAMES)).toEqual([]);
  });

  it('STORY-006 AC8 the keys the page allow-list drops are gone too: annotations, page and catalog extras, outlines, forms, thumbnails, structure', async () => {
    const r = await ok(E1, { keepPages: [1, 3] });
    expect(namesIn(E1, DROPPED_KEYS).length).toBeGreaterThanOrEqual(6);
    expect(namesIn(r.bytes, DROPPED_KEYS)).toEqual([]);
  });

  it('STORY-006 AC8 the text of every kept page is what it was (PDF.js on the source and on the output)', async () => {
    const src = await view(E1); const r = await ok(E1, { keepPages: [1, 3] }); const out = await view(r.bytes);
    expect(out.pageCount).toBe(2);
    expect(out.pageTexts).toEqual([src.pageTexts[0], src.pageTexts[2]]);
    expect(out.pageTexts[0]).toContain(fx.MARKERS.page1);
    expect(out.pageTexts[1]).toContain(fx.MARKERS.page3);
  });

  it('STORY-006 AC8 PDF.js finds no script, no attachment, no annotation, no XMP and no Info text in the output', async () => {
    const src = await view(E1); const out = await view((await ok(E1, { keepPages: [1, 3] })).bytes);
    expect(src.hasJSActions).toBe(true); expect(src.annotations).toBeGreaterThan(0); expect(src.xmp).toBe(true);
    expect(out.hasJSActions).toBe(false);
    expect(out.attachments).toBe(0);
    expect(out.annotations).toBe(0);
    expect(out.xmp).toBe(false);
    for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate']) expect(String(out.info[k] ?? ''), k).toBe('');
  });

  it('STORY-007 the text of the removed page, the orphan object, the attachment, both XMP packets and the Info strings are nowhere in the output (a removed page does not survive in the file)', async () => {
    const r = await ok(E1, { keepPages: [1, 3] });
    const needles = [fx.CANARY_REMOVED_PAGE, fx.MARKERS.orphan, fx.MARKERS.embedded, fx.MARKERS.xmpCatalog, fx.MARKERS.xmpImage, fx.MARKERS.title, fx.MARKERS.author, fx.MARKERS.producer, 'cmd.exe', 'app.alert'];
    expect(stringsIn(E1, needles).length, 'the fixture really has them').toBe(needles.length);
    expect(stringsIn(r.bytes, needles)).toEqual([]);
  });

  it('STORY-006 AC8 and AC1 a kept page keeps its content stream and its image byte for byte (never rasterised, never recompressed)', async () => {
    const r = await ok(E1, { keepPages: [1, 3] });
    expect(stringsIn(r.bytes, [`BT /F1 12 Tf 72 700 Td (${fx.MARKERS.page1}) Tj ET q 100 0 0 100 72 500 cm /Im1 Do Q`, `(${fx.MARKERS.page3}) Tj`])).toHaveLength(2);
    expect(containsBytes(r.bytes, fx.IMAGE_BYTES)).toBe(true);
  });

  it('STORY-006 AC8 the output is one full save, readable without a repair: one header, one xref, one end marker, no object streams, no incremental update', async () => {
    const r = await ok(E1, { keepPages: [1, 3] });
    expect(Buffer.from(r.bytes.subarray(0, 5)).toString('latin1')).toBe('%PDF-');
    expect(count(r.bytes, 'startxref')).toBe(1);
    expect(count(r.bytes, '%%EOF')).toBe(1);
    expect(count(r.bytes, '/ObjStm')).toBe(0);
    expect(count(r.bytes, '/Prev')).toBe(0);
  });

  it('STORY-006 AC8 keeping every page (the default) strips just the same, and the three pages keep their text', async () => {
    const r = await ok(E1);
    expect(r.keptPages).toEqual([1, 2, 3]);
    expect(namesIn(r.bytes, ACTIVE_NAMES)).toEqual([]);
    expect((await view(r.bytes)).pageTexts).toEqual((await view(E1)).pageTexts);
  });

  it('STORY-006 AC8 a clean document passes through unchanged in content: same pages, same text, nothing to remove, and stripping its output again gives the same text', async () => {
    const clean: Uint8Array = fx.clean(3);
    const r = await ok(clean); const again = await ok(r.bytes);
    expect((await view(r.bytes)).pageTexts).toEqual((await view(clean)).pageTexts);
    expect((await view(again.bytes)).pageTexts).toEqual((await view(clean)).pageTexts);
    expect(namesIn(again.bytes, ACTIVE_NAMES)).toEqual([]);
  });

  it('STORY-006 the input bytes are not changed by the call', async () => {
    const copy = Uint8Array.from(E1); await strip(E1, { keepPages: [1, 3] });
    expect(same(E1, copy)).toBe(true);
  });
});

describe('STORY-006 AC8 independent checks: the module hands the output to the engine and refuses when the engine disagrees (ADR-010 step 6a)', () => {
  const real = inspect;
  /** the engine's answer for the output is altered; its answer for the source is left alone */
  const alter = (f: (v: Awaited<ReturnType<typeof inspect>>) => unknown) => async (b: Uint8Array) => (same(b, E1) ? real(b) : (f(await real(b)) as never));
  it('STORY-006 AC8 the engine is asked about the exact bytes that are returned', async () => {
    const seen: Uint8Array[] = []; const r = await ok(E1, { keepPages: [1, 3], inspect: async (b: Uint8Array) => { seen.push(b); return real(b); } });
    expect(seen.some((b) => same(b, r.bytes))).toBe(true);
  });
  it.each([
    ['a different page count', (v: Awaited<ReturnType<typeof inspect>>) => ({ ...v, pageCount: v.pageCount + 1 })],
    ['a changed text on a kept page', (v: Awaited<ReturnType<typeof inspect>>) => ({ ...v, pageTexts: v.pageTexts.map((t, i) => (i === 0 ? t + ' x' : t)) })],
    ['a script action still reported', (v: Awaited<ReturnType<typeof inspect>>) => ({ ...v, hasJSActions: true })],
    ['an attachment still reported', (v: Awaited<ReturnType<typeof inspect>>) => ({ ...v, attachments: 1 })],
  ])('STORY-006 AC9 %s: the file is refused with verification_failed and nothing is returned', async (_n, f) => {
    expect(await strip(E1, { keepPages: [1, 3], inspect: alter(f) })).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it('STORY-006 AC9 an engine that throws on the output refuses the file; it does not throw out of the module and does not pass', async () => {
    expect(await strip(E1, { keepPages: [1, 3], inspect: async (b: Uint8Array) => { if (!same(b, E1)) throw new Error('engine crashed'); return real(b); } })).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it('STORY-006 AC9 an engine that cannot read the SOURCE is a refusal too (unreadable)', async () => {
    const r = await strip(E1, { inspect: async () => { throw new Error('nope'); } });
    expect(r.ok).toBe(false);
  });
});

describe('STORY-006 AC9 a file that cannot be made safe is refused, with a reason and nothing else', () => {
  it.each([
    ['not a PDF', () => fx.notPdf(), 'unreadable'],
    ['a PDF cut short', () => fx.truncated(), 'unreadable'],
    ['an encrypted PDF', () => fx.encrypted(), 'encrypted'],
  ] as const)('STORY-006 AC9 %s: refused as %s', async (_n, make, reason) => {
    expect(await strip(make())).toEqual({ ok: false, reason });
  });

  it.each(['/JavaScript', '/Launch', '/JS', '/EmbeddedFile', '/OpenAction', '/AA'])('STORY-006 AC9 a kept image whose bytes contain %s fails closed: verification_failed (a false refusal is the price)', async (name) => {
    expect(await strip(fx.namesInStream(name))).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it.each(['/Launch', '/JavaScript', '/GoToR'])('STORY-006 AC9 %s inside a Flate stream is found by the inflating scan: verification_failed', async (name) => {
    expect(await strip(fx.namesInFlateStream(name))).toEqual({ ok: false, reason: 'verification_failed' });
  });

  it('STORY-006 AC9 a refusal carries a code and no text of the file: the keys are ok and reason only', async () => {
    for (const make of [fx.notPdf, fx.encrypted, () => fx.namesInStream('/Launch')]) { const r = await strip(make()); expect(Object.keys(r).sort()).toEqual(['ok', 'reason']); }
  });

  it('STORY-006 AC9 the module never throws for hostile input: every fixture gives a result object', async () => {
    for (const name of Object.keys(fx.ALL)) { const r = await strip(fx.ALL[name]()); expect(typeof r.ok, name).toBe('boolean'); }
  });
});

describe('STORY-006 AC9 and ADR-010 step 5: limits on the engine, checked before the work', () => {
  it('STORY-006 the interim limit is 200 pages (THREAT_MODEL 6.8) and every limit is a finite positive number', () => {
    expect(DEFAULT_LIMITS.maxPages).toBe(200);
    for (const k of ['maxPages', 'maxObjects', 'maxInputBytes', 'maxInflatedBytes', 'timeoutMs'] as const) { expect(Number.isFinite(DEFAULT_LIMITS[k]), k).toBe(true); expect(DEFAULT_LIMITS[k], k).toBeGreaterThan(0); }
  });
  it('STORY-006 AC9 exactly the page limit is accepted; one more page is refused: too_many_pages (also when only page 1 is to be kept)', async () => {
    expect((await strip(fx.manyPages(DEFAULT_LIMITS.maxPages))).ok).toBe(true);
    const over = fx.manyPages(DEFAULT_LIMITS.maxPages + 1);
    expect(await strip(over)).toEqual({ ok: false, reason: 'too_many_pages' });
    expect(await strip(over, { keepPages: [1] })).toEqual({ ok: false, reason: 'too_many_pages' });
  });
  it.each([
    ['maxPages', { maxPages: 2 }, 'too_many_pages'],
    ['maxInputBytes', { maxInputBytes: 100 }, 'too_large'],
    ['maxObjects', { maxObjects: 3 }, 'too_many_objects'],
  ] as const)('STORY-006 AC9 a lower %s is honoured: %s', async (_n, limits, reason) => {
    expect(await strip(fx.manyPages(3), { limits })).toEqual({ ok: false, reason });
  });
  it('STORY-006 AC9 a spent time budget refuses with timeout: zero milliseconds, and an already aborted signal', async () => {
    expect(await strip(fx.manyPages(3), { limits: { timeoutMs: 0 } })).toEqual({ ok: false, reason: 'timeout' });
    const ac = new AbortController(); ac.abort();
    expect(await strip(fx.manyPages(3), { signal: ac.signal })).toEqual({ ok: false, reason: 'timeout' });
  });
  it('STORY-006 AC9 a Flate bomb over the inflate cap is refused: too_large, quickly, without inflating it whole', async () => {
    const bomb = fx.flateBomb(Math.ceil(DEFAULT_LIMITS.maxInflatedBytes / (1024 * 1024)) + 8);
    expect(bomb.length, 'the bomb is small on disk').toBeLessThan(2 * 1024 * 1024);
    const t = Date.now(); const r = await strip(bomb);
    expect(r).toEqual({ ok: false, reason: 'too_large' });
    expect(Date.now() - t).toBeLessThan(20_000);
  });
  it('STORY-006 AC9 the same bomb under a lower cap, and a stream just under the cap passes', async () => {
    expect(await strip(fx.flateBomb(8), { limits: { maxInflatedBytes: 4 * 1024 * 1024 } })).toEqual({ ok: false, reason: 'too_large' });
    expect((await strip(fx.flateBomb(1))).ok).toBe(true);
  });
  it.each([[[]], [[0]], [[4]], [[1, 1]], [[3, 1]], [[1.5]]])('STORY-006 AC9 keepPages %j is refused: bad_pages (none, outside the document, duplicated, not ascending, not whole)', async (keepPages) => {
    expect(await strip(E1, { keepPages })).toEqual({ ok: false, reason: 'bad_pages' });
  });
});

describe('STORY-001 AC10 (the strip half) a font and an action that carry script do not come through as script', () => {
  it('STORY-001 AC10 the OpenAction and the script of the font fixture are gone, and the page text is intact', async () => {
    const src: Uint8Array = fx.fontMatrixCanary(); const r = await strip(src);
    if (r.ok) { expect(namesIn(r.bytes, ACTIVE_NAMES)).toEqual([]); expect((await view(r.bytes)).pageTexts[0]).toContain(fx.MARKERS.page1); expect(stringsIn(r.bytes, [`globalThis.${fx.CANARY_GLOBAL} = 2`])).toEqual([]); }
    else expect(r.reason).toBe('verification_failed');
  });
});
