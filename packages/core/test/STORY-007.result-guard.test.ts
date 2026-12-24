// STORY-007 AC1, AC5: under the shipped rule a page is removable only when it is proven blank, AND nothing else says otherwise: no text, no drawn shape, no picture, nothing that may be a result. Graph,
// summary, cover and disclaimer pages are never removed. Synthetic lines only.
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, mayHoldResult, removalThresholds, type PageEvidence } from '../src/extraction/classify.ts';
import { planRemoval } from '../src/extraction/removal.ts';

const page = (lines: string[][], n = 2) => ({ page: n, width: 595, height: 842, items: lines.flatMap((l, r) => l.map((t, c) => ({ text: t, x: 40 + c * 250, y: 200 + r * 20, w: t.length * 5, h: 10 }))) });
const first = evidenceOf({ text: page([['Haemoglobin 13.5 g/dL']], 1), graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok', pictures: false, provablyBlank: false });
const proven = evidenceOf({ text: page([]), graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok', pictures: false, provablyBlank: true });
const removed = (e: PageEvidence) => planRemoval(classifyPages([first, e], removalThresholds), removalThresholds).remove;

describe('STORY-007 AC1 the shipped rule', () => {
  it('STORY-007 AC3 a proven blank page is removed, as blank', () => {
    expect(removed(proven)).toEqual([2]);
  });
  it.each<[string, Partial<PageEvidence>]>([
    ['not proven', { provablyBlank: false }], ['nobody looked', { provablyBlank: undefined }], ['the engine sees text', { textItems: 1 }], ['the engine sees a shape', { graphicsAreaFraction: 0.2 }],
    ['the shapes were not measured', { graphicsAreaFraction: null }], ['the engine sees a picture', { pictures: true }], ['pictures cannot be told', { pictures: null }], ['pictures were not looked for', { pictures: undefined }],
    ['a candidate', { candidates: 1 }], ['it may hold a result', { possibleResult: true }], ['the text failed', { textState: 'failed' }],
  ])('STORY-007 AC1 the page is kept when %s', (_n, o) => {
    expect(removed({ ...proven, ...o })).toEqual([]);
  });
  it.each<[string, Partial<PageEvidence>]>([
    ['graph', { textItems: 12, graphicsAreaFraction: 0.4, axisNumbersOnly: true, titleWords: ['trend'] }], ['summary', { textItems: 8, headings: ['summary'], prose: true }],
    ['cover', { textItems: 4, letterheadOnly: true, isFirstPage: true }], ['disclaimer', { textItems: 9, boilerplate: true, prose: true }],
  ])('STORY-007 AC1 a %s page is never removed', (_n, o) => {
    expect(removed({ ...proven, provablyBlank: false, ...o })).toEqual([]);
  });
  it('STORY-007 AC8 never more than half the pages, and never every page', () => {
    const two = [first, { ...proven, page: 2 }, { ...proven, page: 3 }];
    expect(planRemoval(classifyPages(two, removalThresholds), removalThresholds)).toMatchObject({ remove: [], note: 'too_many' });
    expect(planRemoval(classifyPages([proven], removalThresholds), removalThresholds).remove).toEqual([]);
  });
});

describe('STORY-007 AC5 the second lock: what may be a result', () => {
  it.each([
    ['a value in a sentence', [['Your haemoglobin was found to be 9.2 which is lower than expected.']]], ['a word result', [['HBsAg Non Reactive']]], ['two columns', [['Organism', 'Escherichia coli']]],
    ['Devanagari', [['\u0939\u0940\u092e\u094b']]], ['glyphs with no text mapping', [['\ue001\ue002']]],
  ])('STORY-007 AC5 %s', (_n, lines) => {
    expect(mayHoldResult(page(lines))).toBe(true);
  });
  it.each([['a page number', [['Page 2 of 3']]], ['dates', [['Printed 14-08-2025']]], ['a report id', [['Report ID: EX-18-0001']]], ['a phone number', [['Phone 000-000-0000']]]])('STORY-007 AC5 %s is not one', (_n, lines) => {
    expect(mayHoldResult(page(lines))).toBe(false);
  });
});
