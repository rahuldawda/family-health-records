// STORY-006 AC3 (never upload a larger file), the digital half of AC1, and the order and fallbacks of DOCUMENT_PIPELINE 3.3 and 3.4 (S5-A4), on real PDFs built by fixtures/hostile/hostile-pdfs.mjs.
// Module under test: packages/core/src/extraction/optimise.ts
//   optimiseDigital(input: Uint8Array, opts: { inspect: Inspect, plan?: { remove: number[], kinds: string[] }, candidates?: (bytes: Uint8Array) => Promise<number[]>, limits?: Partial<Limits>, signal?: AbortSignal, strip?: typeof stripActiveContent }): Promise<OptimiseResult>
//   `strip` defaults to the A3 function stripActiveContent; it is a seam so a test can make the stripped copy larger than the input, which real files only do by a few bytes.
//   OptimiseResult = { ok: true, bytes, bytesBefore, bytesAfter, pageCount, removedPageCount, removedPageKinds: string[], kept: 'optimised' | 'original', label: null | 'not_optimised' } | { ok: false, reason: StripReason }
// Order: (1) active content is stripped first (SR-40, the A3 function) and a refusal there is final: nothing is stored, not even as "Not optimised". (2) The pages of the plan are removed in the same pass.
// (3) The result is verified (verifyOptimised, with candidate counts when `candidates` is given). (4) Never larger: when the result is not smaller than the input and the input itself has no active content,
// the input bytes are kept and no page counts as removed. (5) When removal or its verification fails, the stripped copy of the whole file is the result, labelled `not_optimised` (OD-013, STORY-006 AC10).
// Bytes of the result never hold an active name (STORY-006 AC8). Contract: docs/testing/s5/S5-A4.md.
import { describe, expect, it } from 'vitest';
import { optimiseDigital } from '../src/extraction/optimise.ts';
import { stripActiveContent } from '../src/pdf/strip.ts';
import { findActiveNames } from '../src/extraction/verify.ts';
import { inspect, view } from './helpers/pdf-scan.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as fx from '../../../fixtures/hostile/hostile-pdfs.mjs';

const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));
const run = (b: Uint8Array, o: Record<string, unknown> = {}) => optimiseDigital(b, { inspect, ...o } as never);
const ok = async (b: Uint8Array, o: Record<string, unknown> = {}) => { const r = await run(b, o); if (!r.ok) throw new Error(`refused: ${r.reason}`); return r; };
const digits = async (b: Uint8Array) => (await view(b)).pageTexts.map((t) => (t.match(/\d/g) ?? []).length);

describe('STORY-006 AC3 never a larger file than the input', () => {
  it('STORY-006 AC3 a clean input whose stripped copy would be larger is kept as it is: the same bytes, the same size, nothing counted as removed', async () => {
    const input: Uint8Array = fx.clean(3);
    const r = await ok(input);
    expect(same(r.bytes, input)).toBe(true);
    expect(r).toMatchObject({ kept: 'original', label: null, bytesBefore: input.length, bytesAfter: input.length, removedPageCount: 0, removedPageKinds: [], pageCount: 3 });
  });
  it.each([[[]], [[2]], [[1, 3]], [[3]], [[1]]])('STORY-006 AC3 whatever is removed (%j) from a clean document, the result is never larger than the input', async (remove) => {
    const input: Uint8Array = fx.clean(3);
    const r = await ok(input, { plan: { remove, kinds: remove.map(() => 'blank') } });
    expect(r.bytes.length).toBeLessThanOrEqual(input.length);
    expect(r.bytesAfter).toBe(r.bytes.length);
    expect(r.bytesBefore).toBe(input.length);
  });
  it('STORY-006 AC3 when the removal makes the file smaller it is used: the pages are gone, the count and kinds are recorded, and the other pages keep their text', async () => {
    const input: Uint8Array = fx.manyPages(10);
    const r = await ok(input, { plan: { remove: [2, 4, 6], kinds: ['cover', 'blank', 'graph'] } });
    expect(r).toMatchObject({ kept: 'optimised', label: null, pageCount: 7, removedPageCount: 3, removedPageKinds: ['cover', 'blank', 'graph'] });
    expect(r.bytes.length).toBeLessThan(input.length);
    const src = await view(input); const out = await view(r.bytes);
    expect(out.pageTexts).toEqual([1, 3, 5, 7, 8, 9, 10].map((p) => src.pageTexts[p - 1]));
  });
  it('STORY-006 AC3 a removal that would not make the file smaller is not made: the original bytes stay, so the pages stay and no page is counted as removed', async () => {
    const input: Uint8Array = fx.clean(3);
    // removing the one page of a 3-page file whose rewrite costs more than the page saves is not guaranteed smaller; the rule is on the numbers, whichever way they fall
    const r = await ok(input, { plan: { remove: [2], kinds: ['blank'] } });
    if (r.kept === 'original') expect(r).toMatchObject({ removedPageCount: 0, pageCount: 3, bytesAfter: input.length });
    else expect(r).toMatchObject({ removedPageCount: 1, pageCount: 2 });
    expect(r.bytes.length).toBeLessThanOrEqual(input.length);
  });
});

describe('STORY-006 AC8 and 3.3 active content is stripped first, and the original bytes are never kept when they hold any', () => {
  it('STORY-006 AC8 the hostile fixture, nothing removed: the result is not the input, holds no active name and keeps the text of every page', async () => {
    const input: Uint8Array = fx.hostileE1();
    const r = await ok(input);
    expect(same(r.bytes, input)).toBe(false);
    expect(findActiveNames(input).length).toBeGreaterThan(5);
    expect(findActiveNames(r.bytes)).toEqual([]);
    expect(r).toMatchObject({ kept: 'optimised', label: null, removedPageCount: 0, pageCount: 3 });
    expect((await view(r.bytes)).pageTexts).toEqual((await view(input)).pageTexts);
  });
  it('STORY-007 the removed page of the hostile fixture, and its canary, are gone from the file; the count is 1', async () => {
    const input: Uint8Array = fx.hostileE1();
    const r = await ok(input, { plan: { remove: [2], kinds: ['summary'] } });
    expect(r).toMatchObject({ pageCount: 2, removedPageCount: 1, removedPageKinds: ['summary'], label: null });
    expect(findActiveNames(r.bytes)).toEqual([]);
    const { stringsIn } = await import('./helpers/pdf-scan.ts');
    expect(stringsIn(r.bytes, [fx.CANARY_REMOVED_PAGE])).toEqual([]);
  });
  it.each([['encrypted', () => fx.encrypted(), 'encrypted'], ['not a PDF', () => fx.notPdf(), 'unreadable'], ['cut short', () => fx.truncated(), 'unreadable']])(
    'STORY-006 AC9 a file that cannot be stripped (%s) is refused with its reason and nothing else: no "not optimised" copy exists', async (_n, make, reason) => {
      const r = await run(make(), { plan: { remove: [1], kinds: ['blank'] } });
      expect(r).toEqual({ ok: false, reason });
    });
  it('STORY-006 AC9 a file with a name in a kept stream fails closed in the strip step and is refused, not stored as it is', async () => {
    expect(await run(fx.namesInStream('/JavaScript'))).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it('STORY-006 the call never throws for any hostile fixture, with or without a plan', async () => {
    for (const name of Object.keys(fx.ALL)) { const r = await run(fx.ALL[name](), { plan: { remove: [1], kinds: ['blank'] } }); expect(typeof r.ok, name).toBe('boolean'); }
  });
});

describe('STORY-006 AC10 and 3.4 when the removal fails, the cleaned whole file is the result, labelled "Not optimised"', () => {
  const input: Uint8Array = fx.manyPages(6);
  it('STORY-006 AC10 the engine disagrees about the output of the removal (the text of a kept page differs): the result is the stripped whole file, label not_optimised, no page removed', async () => {
    const flaky = async (b: Uint8Array) => { const v = await inspect(b); return v.pageCount < 6 ? { ...v, pageTexts: v.pageTexts.map((t, i) => (i === 0 ? `${t} changed` : t)) } : v; };
    const r = await ok(input, { inspect: flaky, plan: { remove: [2, 3], kinds: ['blank', 'blank'] } });
    expect(r).toMatchObject({ label: 'not_optimised', removedPageCount: 0, removedPageKinds: [], pageCount: 6 });
    expect(findActiveNames(r.bytes)).toEqual([]);
    expect((await view(r.bytes)).pageTexts).toEqual((await view(input)).pageTexts);
  });
  it('STORY-006 AC10 the candidate counts differ after the removal: same fallback (a page that held a candidate went missing)', async () => {
    let calls = 0;
    const candidates = async (b: Uint8Array) => { calls++; const d = await digits(b); return d.length < 6 ? d.map((n, i) => (i === 0 ? n + 1 : n)) : d; };
    const r = await ok(input, { candidates, plan: { remove: [4], kinds: ['graph'] } });
    expect(calls).toBeGreaterThan(0);
    expect(r).toMatchObject({ label: 'not_optimised', removedPageCount: 0, pageCount: 6 });
  });
  it('STORY-006 AC10 with matching candidate counts the removal goes through and carries no label', async () => {
    const candidates = async (b: Uint8Array) => digits(b);
    const r = await ok(input, { candidates, plan: { remove: [4], kinds: ['graph'] } });
    expect(r).toMatchObject({ label: null, removedPageCount: 1, pageCount: 5 });
  });
  it('STORY-006 AC10 a plan that cannot be carried out is refused as bad_pages: a page that does not exist, a duplicate, not ascending, all pages (never zero pages)', async () => {
    for (const remove of [[0], [7], [2, 2], [3, 2], [1, 2, 3, 4, 5, 6]]) {
      expect(await run(input, { plan: { remove, kinds: remove.map(() => 'blank') } }), JSON.stringify(remove)).toEqual({ ok: false, reason: 'bad_pages' });
    }
  });
  it('STORY-006 the input bytes are not changed by the call', async () => {
    const copy = Uint8Array.from(input);
    await run(input, { plan: { remove: [2], kinds: ['blank'] } });
    expect(same(input, copy)).toBe(true);
  });
  it('STORY-006 a result or a refusal carries no text of the file: only numbers, codes and kinds', async () => {
    const r = await ok(fx.hostileE1(), { plan: { remove: [2], kinds: ['summary'] } });
    expect(Object.keys(r).sort()).toEqual(['bytes', 'bytesAfter', 'bytesBefore', 'kept', 'label', 'ok', 'pageCount', 'removedPageCount', 'removedPageKinds']);
    expect(Object.keys(await run(fx.notPdf())).sort()).toEqual(['ok', 'reason']);
  });
});

describe('STORY-006 AC3 the size rule, on forced sizes', () => {
  /** the real strip, then padding after the end marker so the stripped copy is larger than the input (readers ignore bytes after %%EOF) */
  const padded = (extra: number) => async (b: Uint8Array, o: never) => {
    const r = await stripActiveContent(b, o);
    return r.ok ? { ...r, bytes: Uint8Array.from([...r.bytes, ...new Uint8Array(extra).fill(32)]) } : r;
  };
  it('STORY-006 AC3 a removal whose result is larger than the clean input is not used: the original bytes stay, no page counts as removed', async () => {
    const input: Uint8Array = fx.manyPages(6);
    const r = await ok(input, { strip: padded(input.length * 2), plan: { remove: [2], kinds: ['blank'] } });
    expect(same(r.bytes, input)).toBe(true);
    expect(r).toMatchObject({ kept: 'original', removedPageCount: 0, removedPageKinds: [], pageCount: 6, bytesAfter: input.length, label: null });
  });
  it('STORY-006 AC8 an input WITH active content is never kept as it is, even when its stripped copy is larger: the stripped copy is the result', async () => {
    const input: Uint8Array = fx.hostileE1();
    for (const plan of [undefined, { remove: [2], kinds: ['summary'] }]) {
      const r = await ok(input, { strip: padded(input.length * 2), ...(plan ? { plan } : {}) });
      expect(same(r.bytes, input), JSON.stringify(plan)).toBe(false);
      expect(findActiveNames(r.bytes)).toEqual([]);
      expect(r.kept).toBe('optimised');
      expect(r.bytes.length).toBeGreaterThan(input.length);
    }
  });
});
