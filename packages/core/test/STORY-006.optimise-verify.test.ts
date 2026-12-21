// STORY-006 AC1, AC3 and DOCUMENT_PIPELINE 3.4 (S5-A4): the checks made on an optimised file before it is stored, and the scan for active content that decides whether the original bytes may be kept.
// Modules under test: packages/core/src/extraction/verify.ts
//   verifyOptimised({ before, after, removedPages, candidatesBefore, candidatesAfter, bytesBefore, bytesAfter }): { ok: boolean; failed: ('page_count' | 'text' | 'candidates' | 'size' | 'active_content')[] }
//     before and after are what the engine says of the input and of the output (pageCount, pageTexts, hasJSActions, attachments); candidates* hold one count per page of that document.
//   findActiveNames(bytes: Uint8Array): string[]   the names of ADR-010 step 6b found in the file or in any inflated stream (also written with #xx escapes), sorted
// Contract: docs/testing/s5/S5-A4.md. Synthetic data only.
import { describe, expect, it } from 'vitest';
import { findActiveNames, verifyOptimised } from '../src/extraction/verify.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as fx from '../../../fixtures/hostile/hostile-pdfs.mjs';

const doc = (texts: string[], o: Record<string, unknown> = {}) => ({ pageCount: texts.length, pageTexts: texts, hasJSActions: false, attachments: 0, ...o });
const before = doc(['one  1', 'two 2', 'three 3', 'four 4']);
const args = (o: Record<string, unknown> = {}) => ({
  before, after: doc(['one 1', 'three 3', 'four 4']), removedPages: [2], candidatesBefore: [1, 0, 1, 1], candidatesAfter: [1, 1, 1], bytesBefore: 1000, bytesAfter: 800, ...o,
}) as never;

describe('STORY-006 AC1 and 3.4 an optimised file passes only when every check passes', () => {
  it('STORY-006 AC1 the good case: page count is the original minus the removed, the text of every kept page is the same (whitespace aside), the candidates are the same, and it is not larger', () => {
    expect(verifyOptimised(args())).toEqual({ ok: true, failed: [] });
  });
  it.each([
    ['one page too many', { after: doc(['one 1', 'three 3', 'four 4', 'x']) }, 'page_count'],
    ['one page too few', { after: doc(['one 1', 'three 3']) }, 'page_count'],
    ['a removed page that does not exist', { removedPages: [9] }, 'page_count'],
    ['a page removed twice', { removedPages: [2, 2], after: doc(['one 1', 'three 3']) }, 'page_count'],
    ['the text of a kept page changed', { after: doc(['one 1', 'three 3 x', 'four 4']) }, 'text'],
    ['the kept pages in another order', { after: doc(['one 1', 'four 4', 'three 3']) }, 'text'],
    ['a digit changed on a kept page', { after: doc(['one 1', 'three 8', 'four 4']) }, 'text'],
    ['a candidate count changed on a kept page', { candidatesAfter: [1, 0, 1] }, 'candidates'],
    ['a candidate appeared on a kept page', { candidatesAfter: [1, 2, 1] }, 'candidates'],
    ['the output is larger', { bytesAfter: 1001 }, 'size'],
    ['a script action is still reported', { after: doc(['one 1', 'three 3', 'four 4'], { hasJSActions: true }) }, 'active_content'],
    ['an attachment is still reported', { after: doc(['one 1', 'three 3', 'four 4'], { attachments: 1 }) }, 'active_content'],
  ])('STORY-006 3.4 %s fails: %s', (_n, o, why) => {
    const r = verifyOptimised(args(o));
    expect(r.ok).toBe(false);
    expect(r.failed).toContain(why);
  });
  it('STORY-006 3.4 equal size is allowed (not larger); every failure is listed, not only the first', () => {
    expect(verifyOptimised(args({ bytesAfter: 1000 })).ok).toBe(true);
    expect(verifyOptimised(args({ bytesAfter: 5000, candidatesAfter: [0, 0, 0], after: doc(['x', 'y', 'z']) })).failed.sort()).toEqual(['candidates', 'size', 'text']);
  });
  it('STORY-006 AC1 whitespace is normalised, nothing else: line breaks, tabs and runs of spaces equal one space; letters and digits must match exactly; case counts', () => {
    expect(verifyOptimised(args({ after: doc(['one\n1', 'three\t\t3', ' four   4 ']) })).ok).toBe(true);
    expect(verifyOptimised(args({ after: doc(['One 1', 'three 3', 'four 4']) })).failed).toContain('text');
  });
  it('STORY-006 AC1 nothing removed: same pages, same text, and the verdict follows the same rules', () => {
    const same = { before, after: doc(['one 1', 'two 2', 'three 3', 'four 4']), removedPages: [], candidatesBefore: [1, 0, 1, 1], candidatesAfter: [1, 0, 1, 1], bytesBefore: 10, bytesAfter: 10 };
    expect(verifyOptimised(same as never)).toEqual({ ok: true, failed: [] });
  });
  it('STORY-006 3.4 the verdict carries codes only: no text of a page', () => {
    const r = verifyOptimised(args({ after: doc(['SECRET Name', 'three 3', 'four 4']) }));
    expect(JSON.stringify(r)).not.toMatch(/SECRET|Name/);
    expect(Object.keys(r).sort()).toEqual(['failed', 'ok']);
  });
});

describe('STORY-006 AC3 findActiveNames: the scan that says whether the original bytes are clean', () => {
  it('STORY-006 AC3 a clean document has none; the hostile fixture has the names of ADR-010 step 6b, including a name written with #xx', () => {
    expect(findActiveNames(fx.clean(3))).toEqual([]);
    const names = findActiveNames(fx.hostileE1());
    for (const n of ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'FileAttachment', 'AA', 'Metadata']) expect(names, n).toContain(n);
  });
  it('STORY-006 AC3 a name inside a Flate stream is found, and /JS is not found in /JSON', () => {
    expect(findActiveNames(fx.namesInFlateStream('/Launch'))).toContain('Launch');
    expect(findActiveNames(new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /JSON >> endobj'))).toEqual([]);
  });
  it('STORY-006 AC3 the result is sorted and has no duplicates', () => {
    const n = findActiveNames(fx.hostileE1());
    expect(n).toEqual([...new Set(n)].sort());
  });
  it('STORY-006 AC3 garbage in is not an error: no PDF at all gives an empty list', () => {
    expect(findActiveNames(fx.notPdf())).toEqual([]);
    expect(findActiveNames(new Uint8Array())).toEqual([]);
  });
});
