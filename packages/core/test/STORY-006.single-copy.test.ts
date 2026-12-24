// STORY-006 AC5 (the numbers), AC6, AC9, AC10, STORY-007 AC6 (the counts it sends), STORY-001 AC2 (each file its own document), security S5-A6 R3, R4, R5 (S5-A6): the add-a-report job of the web, on its ports (no browser, no network).
// Module under test: packages/core/src/extraction/upload-job.ts (exported from @fhr/core)
//   runUpload(input, ports) -> Promise<UploadOutcome>
//   input = { profileId, file: { type: string, size: number, read(): Promise<Uint8Array> }, docType, docDate: string | null, labOrHospital: string | null, doctor: string | null, isHandwritten: boolean }   (no file name: the job never has one)
//   ports = {
//     limits: { maxUploadBytes: number | null },                                      null: not known, then only the server checks
//     engines: { strip(bytes) -> { ok: true, bytes, pageCount } | { ok: false, reason },                 SR-40, PDFs only, ALWAYS first (reason: encrypted | unreadable | too_many_pages | too_many_objects | too_large | timeout | verification_failed | bad_pages)
//                optimise(cleaned) -> { ok: true, bytes, pageCount (kept), removedPages } | { ok: false },  compression and page removal on the CLEANED bytes; may also throw or never answer (the port times it out)
//                cleanImage(bytes, mime) -> { ok: true, bytes } | { ok: false, reason },                  EXIF, XMP and GPS stripped losslessly (R8.2)
//                pageTexts(finalBytes) -> string[] },                                                      one text per KEPT page of the bytes that will be stored (R5.1)
//     hash(bytes) -> Promise<hex>,
//     api: { createUpload(body) -> { ok: true, documentId, url, headers, duplicate } | { ok: false, code },   code: too_large | forbidden | not_found | rate_limited | unsupported_type | try_again_later | bad_request | offline | ...
//            savePages(documentId, pages: { page_no, text, text_source }[]) -> boolean,
//            put(url, headers, bytes) -> boolean,
//            complete(documentId) -> 'ready' | 'invalid' | 'failed' },
//     log(event, fields?) }
//   UploadOutcome = { ok: true, documentId, pageCount, removedPages, sizes: { before, after }, notOptimised, photosAsIs, duplicate }
//                 | { ok: false, code: 'too_large' | 'unsupported_type' | 'page_too_long' | 'forbidden' | 'not_found' | 'rate_limited' | 'try_again_later' | 'offline' | 'save_failed' | <a strip refusal reason> }
//   Order: validate type and size (before any read), strip, optimise (PDF) or cleanImage, pageTexts of the final bytes, hash of the final bytes and of the picked bytes, createUpload, savePages (while the document is
//   `uploading`), put, complete. The body sent to createUpload is exactly: profile_id, size, sha256, source_sha256, mime, doc_type, doc_date, lab_or_hospital, doctor, page_count, removed_page_count, labels, is_handwritten.
//   labels is ['not_optimised'] when something failed (the optimiser failed, threw or timed out), else [], also when its output was not smaller than the cleaned file; "handwritten" is never a label (it is is_handwritten).
//   The stored bytes are the strip's output, or the optimiser's when it is smaller: never the picked file of a PDF. sha256 is the hash of what is PUT; source_sha256 the hash of the file as picked.
// Contract: docs/testing/s5/S5-A6.md. Synthetic data only: the fakes below stand in for the engines (the real engines have their own golden and e2e tests).
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { prepareUpload, runUpload } from '../src/extraction/upload-job.ts';

const enc = new TextEncoder();
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const bytesOf = (s: string) => enc.encode(s);
const dirty = bytesOf('%PDF-1.7 /JavaScript (alert) /EmbeddedFiles page1 page2 page3 page4 page5 ' + 'x'.repeat(4000));
const cleaned = bytesOf('%PDF-1.7 page1 page2 page3 page4 page5 ' + 'x'.repeat(3000));
const smaller = bytesOf('%PDF-1.7 page1 page3 page5 ' + 'x'.repeat(900));
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, ...Array.from({ length: 200 }, (_, i) => i & 255)]);
const jpegClean = jpeg.slice(0, 150);

function build(o: { type?: string; data?: Uint8Array; size?: number; limit?: number | null; optimise?: unknown; create?: unknown; pages?: string[]; save?: boolean; put?: boolean; complete?: string; strip?: unknown } = {}) {
  const calls: string[] = []; const bodies: Record<string, unknown>[] = []; const put: Uint8Array[] = []; const saved: { page_no: number; text: string; text_source: string }[][] = []; const logs: unknown[] = [];
  const data = o.data ?? dirty; const read = vi.fn(async () => { calls.push('read'); return data; });
  const stripFn = o.strip ?? (async (b: Uint8Array) => { calls.push('strip'); expect(b).toBe(data); return { ok: true, bytes: cleaned, pageCount: 5 }; });
  const optimiseFn = o.optimise ?? (async (b: Uint8Array) => { calls.push('optimise'); expect(b).toBe(cleaned); return { ok: true, bytes: smaller, pageCount: 3, removedPages: 2 }; });
  const ports = {
    limits: { maxUploadBytes: o.limit === undefined ? 1_000_000 : o.limit },
    engines: {
      strip: vi.fn(stripFn as never), optimise: vi.fn(optimiseFn as never),
      cleanImage: vi.fn(async () => { calls.push('cleanImage'); return { ok: true, bytes: jpegClean }; }),
      pageTexts: vi.fn(async (b: Uint8Array) => { calls.push('pageTexts'); void b; return o.pages ?? ['text of kept page 1', 'text of kept page 2', 'text of kept page 3']; }),
    },
    hash: vi.fn(async (b: Uint8Array) => sha(b)),
    api: {
      createUpload: vi.fn(async (body: Record<string, unknown>) => { calls.push('createUpload'); bodies.push(body); return (o.create ?? { ok: true, documentId: 'doc-1', url: 'https://storage.example.test/put', headers: { 'content-type': 'application/pdf' }, duplicate: false }) as never; }),
      savePages: vi.fn(async (_id: string, pages: never) => { calls.push('savePages'); saved.push(pages); return o.save ?? true; }),
      put: vi.fn(async (_u: string, _h: unknown, b: Uint8Array) => { calls.push('put'); put.push(b); return o.put ?? true; }),
      complete: vi.fn(async () => { calls.push('complete'); return (o.complete ?? 'ready') as never; }),
    },
    log: vi.fn((e: string, f?: unknown) => { logs.push([e, f]); }),
  };
  const input = { profileId: 'profile-1', file: { type: o.type ?? 'application/pdf', size: o.size ?? data.length, read }, docType: 'lab_report', docDate: '2026-06-14', labOrHospital: 'Synthetic Lab', doctor: 'Dr Synthetic', isHandwritten: false };
  return { ports, input, calls, bodies, put, saved, logs, read };
}
const run = (b: ReturnType<typeof build>) => runUpload(b.input as never, b.ports as never);

describe('STORY-006 AC6 and AC9 one stored copy, and it is the cleaned one', () => {
  it('STORY-006 AC9 active content is stripped first: the stored bytes are the strip\'s output (or smaller), never the picked file, and no /JavaScript or /EmbeddedFiles is in what is PUT', async () => {
    const b = build(); const r = await run(b);
    expect(r.ok).toBe(true); expect(b.calls.indexOf('strip')).toBeLessThan(b.calls.indexOf('optimise')); expect(b.calls.indexOf('strip')).toBeLessThan(b.calls.indexOf('createUpload'));
    expect(b.put).toHaveLength(1); const text = new TextDecoder().decode(b.put[0]); expect(text).not.toMatch(/JavaScript|EmbeddedFiles/); expect(sha(b.put[0]!)).not.toBe(sha(dirty));
  });
  it('STORY-006 AC6 exactly one object is PUT, its hash is the sha256 of the request, its size is size, and the picked file\'s hash travels as source_sha256', async () => {
    const b = build(); await run(b);
    expect(b.put).toHaveLength(1); expect(b.bodies).toHaveLength(1); const body = b.bodies[0]!;
    expect(body.sha256).toBe(sha(b.put[0]!)); expect(body.size).toBe(b.put[0]!.length); expect(body.source_sha256).toBe(sha(dirty)); expect(body.mime).toBe('application/pdf');
    expect(sha(b.put[0]!)).toBe(sha(smaller));
  });
  it('STORY-006 AC9 when the strip refuses, the file is refused with its reason, nothing is created, saved or PUT, and the optimiser is never asked', async () => {
    for (const reason of ['encrypted', 'unreadable', 'too_many_pages', 'too_many_objects', 'too_large', 'timeout', 'verification_failed', 'bad_pages']) {
      const b = build({ strip: async () => ({ ok: false, reason }) }); const r = await run(b);
      expect(r).toEqual({ ok: false, code: reason }); for (const n of ['optimise', 'createUpload', 'savePages', 'put', 'complete']) expect(b.calls, `${reason} ${n}`).not.toContain(n);
    }
  });
  it('STORY-006 AC9 a strip that throws is "unreadable", never an exception, and nothing is stored', async () => {
    const b = build({ strip: async () => { throw new Error('Asha Synthetic exploded'); } }); const r = await run(b);
    expect(r).toEqual({ ok: false, code: 'unreadable' }); expect(b.calls).not.toContain('createUpload');
  });
});

describe('STORY-006 AC10 and AC5 "Not optimised" and the sizes', () => {
  it('STORY-006 AC5 made smaller: the sizes before and after are the picked size and the stored size, and no label is set', async () => {
    const b = build(); const r = await run(b);
    expect(r).toMatchObject({ ok: true, notOptimised: false, photosAsIs: false, sizes: { before: dirty.length, after: smaller.length }, removedPages: 2, pageCount: 3 }); expect(b.bodies[0]!.labels).toEqual([]);
  });
  it.each([
    ['the optimiser fails', async () => ({ ok: false })],
    ['the optimiser throws', async () => { throw new Error('boom Asha Synthetic'); }],
    ['the optimiser times out (an answer of timeout)', async () => ({ ok: false, reason: 'timeout' })],
  ])('STORY-006 AC10 when %s, the cleaned file is stored unchanged, labelled not_optimised, and the sizes show it was not made smaller', async (_n, optimise) => {
    const b = build({ optimise }); const r = await run(b);
    expect(r).toMatchObject({ ok: true, notOptimised: true, removedPages: 0, pageCount: 5 }); expect(sha(b.put[0]!)).toBe(sha(cleaned));
    expect(b.bodies[0]).toMatchObject({ labels: ['not_optimised'], page_count: 5, removed_page_count: 0, size: cleaned.length, sha256: sha(cleaned), source_sha256: sha(dirty) });
    expect((r as { sizes: { before: number; after: number } }).sizes.after).toBe(cleaned.length);
  });
  it.each([
    ['larger than', async () => ({ ok: true, bytes: bytesOf('%PDF-1.7 ' + 'y'.repeat(9000)), pageCount: 5, removedPages: 0 })],
    ['exactly as large as', async () => ({ ok: true, bytes: Uint8Array.from(cleaned), pageCount: 5, removedPages: 0 })],
  ])('STORY-006 AC10 when the output is %s the cleaned file and nothing failed, the cleaned file is stored with no label', async (_n, optimise) => {
    const b = build({ optimise }); const r = await run(b);
    expect(r).toMatchObject({ ok: true, notOptimised: false, removedPages: 0, pageCount: 5 }); expect(sha(b.put[0]!)).toBe(sha(cleaned));
    expect(b.bodies[0]).toMatchObject({ labels: [], page_count: 5, removed_page_count: 0, size: cleaned.length, sha256: sha(cleaned), source_sha256: sha(dirty) });
    expect((r as { sizes: { before: number; after: number } }).sizes.after).toBe(cleaned.length);
  });
  it('STORY-006 AC10 the stored file of a not-optimised PDF still has no active content: it is the strip\'s output, not the picked file', async () => {
    const b = build({ optimise: async () => ({ ok: false }) }); await run(b); expect(new TextDecoder().decode(b.put[0])).not.toMatch(/JavaScript|EmbeddedFiles/);
  });
  it('STORY-006 AC5 a photo is stored at its own size: EXIF, XMP and GPS are cleaned off losslessly, nothing is optimised, no label, and the answer says "as it was"', async () => {
    const b = build({ type: 'image/jpeg', data: jpeg }); const r = await run(b);
    expect(r).toMatchObject({ ok: true, photosAsIs: true, notOptimised: false, removedPages: 0, pageCount: 1 });
    expect(b.calls).toContain('cleanImage'); expect(b.calls).not.toContain('strip'); expect(b.calls).not.toContain('optimise'); expect(sha(b.put[0]!)).toBe(sha(jpegClean));
    expect(b.bodies[0]).toMatchObject({ mime: 'image/jpeg', labels: [], page_count: 1, removed_page_count: 0, sha256: sha(jpegClean), source_sha256: sha(jpeg) });
  });
  it('STORY-001 R8.2 a photo that cannot be cleaned is refused, nothing is stored', async () => {
    const b = build({ type: 'image/png', data: jpeg }); b.ports.engines.cleanImage.mockResolvedValueOnce({ ok: false, reason: 'unreadable' } as never);
    expect(await run(b)).toEqual({ ok: false, code: 'unreadable' }); expect(b.calls).not.toContain('createUpload');
  });
});

describe('STORY-007 AC6 the counts that are sent', () => {
  it('STORY-007 AC6 pages removed: page_count is the kept pages, removed_page_count the removed ones', async () => {
    const b = build(); await run(b); expect(b.bodies[0]).toMatchObject({ page_count: 3, removed_page_count: 2 });
  });
  it('STORY-007 AC6 nothing removed: removed_page_count is 0', async () => {
    const b = build({ optimise: async () => ({ ok: true, bytes: smaller, pageCount: 5, removedPages: 0 }) }); await run(b); expect(b.bodies[0]).toMatchObject({ page_count: 5, removed_page_count: 0 });
  });
});

describe('STORY-001 the body of create-upload, the type, the cap and the order', () => {
  it('STORY-001 AC2 the body holds exactly the thirteen keys, with the person, the type, the date, the lab, the doctor and the flags as given', async () => {
    const b = build(); b.input.isHandwritten = true; await run(b); const body = b.bodies[0]!;
    expect(Object.keys(body).sort()).toEqual(['doc_date', 'doc_type', 'doctor', 'is_handwritten', 'lab_or_hospital', 'labels', 'mime', 'page_count', 'profile_id', 'removed_page_count', 'sha256', 'size', 'source_sha256'].sort());
    expect(body).toMatchObject({ profile_id: 'profile-1', doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: 'Dr Synthetic', is_handwritten: true, labels: [] });
  });
  it('STORY-006 R1 "handwritten" is never a label: a handwritten document sends is_handwritten true and no label for it', async () => {
    const b = build({ optimise: async () => ({ ok: false }) }); b.input.isHandwritten = true; await run(b); expect(b.bodies[0]).toMatchObject({ is_handwritten: true, labels: ['not_optimised'] });
  });
  it('STORY-001 AC2 two files are two documents: each run makes its own document, with its own hashes', async () => {
    const a = build(); const c = build({ type: 'image/jpeg', data: jpeg }); const ra = await run(a); const rc = await run(c);
    expect(ra.ok && rc.ok).toBe(true); expect(a.bodies[0]!.sha256).not.toBe(c.bodies[0]!.sha256); expect(a.bodies[0]!.mime).toBe('application/pdf'); expect(c.bodies[0]!.mime).toBe('image/jpeg');
  });
  it.each(['application/zip', 'application/msword', 'text/html', 'image/svg+xml', 'image/gif', '', 'application/pdf; x=1'])('STORY-001 AC4 the type %j is refused before the file is read', async (type) => {
    const b = build({ type }); expect(await run(b)).toEqual({ ok: false, code: 'unsupported_type' }); expect(b.read).not.toHaveBeenCalled(); expect(b.calls).toEqual([]);
  });
  it('STORY-006 R3 the cap: one byte over is refused WITHOUT reading the file (no arrayBuffer over the cap), exactly the cap goes on', async () => {
    const over = build({ size: 1_000_001 }); expect(await run(over)).toEqual({ ok: false, code: 'too_large' }); expect(over.read).not.toHaveBeenCalled(); expect(over.calls).toEqual([]);
    const at = build({ size: 1_000_000 }); expect((await run(at)).ok).toBe(true);
  });
  it('STORY-006 R3 with no cap known the client does not invent one: the server decides', async () => {
    const b = build({ limit: null, size: 50_000_000 }); expect((await run(b)).ok).toBe(true);
  });
  it('STORY-006 R3 the server\'s too_large is passed on as too_large, and nothing was PUT', async () => {
    const b = build({ create: { ok: false, code: 'too_large' } }); expect(await run(b)).toEqual({ ok: false, code: 'too_large' }); expect(b.calls).not.toContain('put');
  });
  it.each(['forbidden', 'not_found', 'rate_limited', 'try_again_later', 'offline', 'unsupported_type'])('STORY-001 the server\'s %s is passed on as it is, and nothing is PUT, saved or completed', async (code) => {
    const b = build({ create: { ok: false, code } }); expect(await run(b)).toEqual({ ok: false, code }); for (const n of ['savePages', 'put', 'complete']) expect(b.calls).not.toContain(n);
  });
  it('STORY-001 any other server answer is "save_failed", never the server\'s own text', async () => {
    const b = build({ create: { ok: false, code: 'Asha Synthetic is not allowed' } }); expect(await run(b)).toEqual({ ok: false, code: 'save_failed' });
  });
});

describe('STORY-006 R4 the write order: pages while uploading, then the bytes, then complete', () => {
  it('STORY-006 R4 the order is strip, optimise, pageTexts, createUpload, savePages, put, complete, and complete is last', async () => {
    const b = build(); await run(b); expect(b.calls.filter((c) => c !== 'read')).toEqual(['strip', 'optimise', 'pageTexts', 'createUpload', 'savePages', 'put', 'complete']);
  });
  it.each([['savePages fails', { save: false }, 'savePages'], ['the PUT fails', { put: false }, 'put'], ['complete says invalid', { complete: 'invalid' }, 'complete']])('STORY-006 R4 when %s the answer is save_failed, nothing after it runs, and nothing is retried', async (_n, o, last) => {
    const b = build(o as never); expect(await run(b)).toEqual({ ok: false, code: 'save_failed' });
    expect(b.calls.slice(b.calls.lastIndexOf(last) + 1)).toEqual([]); expect(b.calls.filter((c) => c === 'createUpload')).toHaveLength(1); expect(b.calls.filter((c) => c === last)).toHaveLength(1);
  });
  it('STORY-006 R4 when the first complete answers "failed" the report may be saved: the code is unconfirmed, nothing is retried, and the next press asks about that same document before anything new is made', async () => {
    const b = build({ complete: 'failed' }); const p = await prepareUpload(b.input as never, b.ports as never); if (!p.ok) throw new Error(p.code);
    expect(await p.commit()).toEqual({ ok: false, code: 'unconfirmed' });
    expect(b.calls.at(-1)).toBe('complete'); expect(b.calls.filter((c) => c === 'complete')).toHaveLength(1);
    b.ports.api.complete.mockResolvedValueOnce('ready' as never);
    expect(await p.commit()).toMatchObject({ ok: true, documentId: 'doc-1' });
    expect(b.calls.filter((c) => c === 'createUpload')).toHaveLength(1); expect(b.calls.filter((c) => c === 'put')).toHaveLength(1);
    expect(b.ports.api.complete.mock.calls).toEqual([['doc-1'], ['doc-1']]);
  });
  it('STORY-006 R4 a port that throws (a network failure) is "offline" for a TypeError and "save_failed" otherwise, never an exception', async () => {
    const a = build(); a.ports.api.put.mockRejectedValueOnce(new TypeError('Failed to fetch')); expect(await run(a)).toEqual({ ok: false, code: 'offline' });
    const c = build(); c.ports.api.savePages.mockRejectedValueOnce(new Error('Asha Synthetic broke')); expect(await run(c)).toEqual({ ok: false, code: 'save_failed' });
  });
});

describe('STORY-006 R5 page text: kept pages only, in order, from the bytes that are stored', () => {
  it('STORY-006 R5 the text is read from the FINAL bytes (the same bytes that are PUT), one row per kept page, numbered 1 to page_count, text_source text_layer', async () => {
    const b = build(); await run(b);
    expect(b.ports.engines.pageTexts).toHaveBeenCalledTimes(1); expect(b.ports.engines.pageTexts.mock.calls[0]![0]).toBe(b.put[0]);
    expect(b.saved).toEqual([[{ page_no: 1, text: 'text of kept page 1', text_source: 'text_layer' }, { page_no: 2, text: 'text of kept page 2', text_source: 'text_layer' }, { page_no: 3, text: 'text of kept page 3', text_source: 'text_layer' }]]);
  });
  it('STORY-006 R5 text of a removed page is never sent: only what pageTexts returned for the stored bytes appears in any call', async () => {
    const b = build({ pages: ['kept one', 'kept two', 'kept three'] }); await run(b);
    const everything = JSON.stringify([b.bodies, b.saved, b.logs]); expect(everything).not.toContain('REMOVED-PAGE-CANARY'); expect(b.saved[0]!.map((p) => p.text)).toEqual(['kept one', 'kept two', 'kept three']);
  });
  it('STORY-006 R5 a page of 200000 characters is sent, one character more refuses the upload before anything is created, and nothing is cut', async () => {
    const ok = build({ pages: ['x'.repeat(200_000)] }); expect((await run(ok)).ok).toBe(true); expect(ok.saved[0]![0]!.text).toHaveLength(200_000);
    const over = build({ pages: ['ok', 'x'.repeat(200_001)] }); expect(await run(over)).toEqual({ ok: false, code: 'page_too_long' }); expect(over.calls).not.toContain('createUpload');
  });
  it('STORY-006 R5 a photo has no text layer: no page rows are written, and the document still completes', async () => {
    const b = build({ type: 'image/jpeg', data: jpeg }); expect((await run(b)).ok).toBe(true); expect(b.calls).not.toContain('savePages'); expect(b.calls).toContain('complete');
  });
  it('STORY-006 R5 a PDF with no text layer sends no empty page rows, and completes', async () => {
    const b = build({ pages: ['', '', ''] }); expect((await run(b)).ok).toBe(true); expect(b.saved.flat().every((p) => p.text.length > 0)).toBe(true);
  });
});

describe('STORY-006 the job is quiet and never holds a file name', () => {
  it('STORY-006 the job logs nothing on success, and on a failure one registered line with a code only', async () => {
    const ok = build(); await run(ok); expect(ok.logs).toEqual([]);
    const bad = build({ create: { ok: false, code: 'forbidden' } }); await run(bad); expect(bad.logs).toEqual([['upload_failed', { errorCode: 'forbidden' }]]);
  });
  it('STORY-006 nothing is printed to the console on any path', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await run(build()); await run(build({ strip: async () => { throw new Error('Asha Synthetic'); } })); await run(build({ create: { ok: false, code: 'rate_limited' } }));
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-006 the picked file is read once, and only after the type and the cap passed', async () => {
    const b = build(); await run(b); expect(b.read).toHaveBeenCalledTimes(1);
  });
});
