// STORY-007 AC1, AC5: a page that may show a result is kept whatever the thresholds: a number that is not a date, a page number, an id or a phone number; a result word; two columns; writing that cannot be
// read; drawn marks with or without text. "Blank" is a page with no text that draws nothing. Synthetic lines only.
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, mayHoldResult, parseRemovalThresholds, type PageEvidence } from '../src/extraction/classify.ts';
import { planRemoval } from '../src/extraction/removal.ts';

/** As loose as thresholds can be, so only the guard holds a page. */
const loose = parseRemovalThresholds({ removal: { blankInkMax: 1, blankTextItemsMax: 200, graphAreaMin: 0, graphTextItemsMax: 400, minSignals: 1, maxRemovedFraction: 1, removalRateTarget: 0 } });
const page = (lines: string[][], n = 2) => ({ page: n, width: 595, height: 842, items: lines.flatMap((l, r) => l.map((t, c) => ({ text: t, x: 40 + c * 250, y: 200 + r * 20, w: t.length * 5, h: 10 }))) });
const removed = (p: ReturnType<typeof page>, shapes: PageEvidence['shapes'] = 'none') => {
  const e = [page([['Haemoglobin 13.5 g/dL']], 1), p].map((text, i) => evidenceOf({ text, graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok', pictures: false, shapes: i === 0 ? 'none' : shapes }));
  return planRemoval(classifyPages(e, loose), loose).remove.includes(2);
};

describe('STORY-007 AC1 a page that may show a result is kept', () => {
  it.each([
    ['a value in a sentence', [['Your haemoglobin was found to be 9.2 which is lower than expected.']]],
    ['a value in a sentence after a date', [['On 14-08-2025 the reading was 150/95 and higher than we would like.']]],
    ['point labels', [['7.1'], ['7.9'], ['8.4']]],
    ['a latest value', [['Latest: 242']]],
    ['a titre', [['ANA titre 1:320']]],
    ['a word result', [['Blood Group O Positive']]],
    ['another word result', [['HBsAg Non Reactive']]],
    ['two columns', [['Organism', 'Escherichia coli']]],
    ['a page number with something else after it', [['Page 2 of 3, sugar 250']]],
    ['Devanagari', [['\u0939\u0940\u092e\u094b\u0917\u094d\u0932\u094b\u092c\u093f\u0928']]],
    ['glyphs with no text mapping', [['\ue001\ue002']]],
  ])('STORY-007 AC1 %s', (_n, lines) => {
    expect(mayHoldResult(page(lines))).toBe(true);
    expect(removed(page(lines))).toBe(false);
  });
  it.each([
    ['nothing', []], ['a page number', [['Page 2 of 3']]], ['dates', [['Printed 14-08-2025'], ['14 Aug 2025']]], ['a report id', [['Report ID: EX-18-0001']]],
    ['a phone number', [['Phone 000-000-0000']]], ['plain prose', [['Detailed results are on the previous pages.']]],
  ])('STORY-007 AC3 %s is not taken for a result', (_n, lines) => {
    expect(mayHoldResult(page(lines))).toBe(false);
  });
  it('STORY-007 AC3 a page with no text that draws nothing is removed', () => {
    expect(removed(page([]))).toBe(true);
  });
  it.each(['lines', 'marks', null] as const)('STORY-007 AC1 a page with no text that draws %s is kept: it is not provably blank', (shapes) => {
    expect(removed(page([]), shapes)).toBe(false);
  });
  it('STORY-007 AC1 a page of words that also draws marks (results as outlines) is kept', () => {
    expect(removed(page([['Lipid trend']]), 'marks')).toBe(false);
  });
});
