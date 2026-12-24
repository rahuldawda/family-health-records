// STORY-026, STORY-074: a printed range the app cannot read as limits gives no status: "No range on report" would not be true beside the printed text. Synthetic.
import { describe, expect, it } from 'vitest';
import { listReportValues, lineRowOfListed, printedStatus, shownStatus } from '../src/insights/index.ts';
import type { ReviewValue } from '../src/review/types.ts';

const shown = (o: Record<string, unknown>) => shownStatus({ flag: null, valueOriginal: '182', refLow: null, refHigh: null, refText: null, ...o });

describe('STORY-026 a number beside a printed range that gives no limits', () => {
  it.each(['Desirable < 200', 'Male: 13-17 Female: 12-15', '< 150 / > 499', '0.4 - 4.2 (adults)', 'Negative', '150000 - 410000'])('STORY-026 "%s": no status is shown', (refText) => {
    expect(shown({ refText })).toBeNull();
  });
  it('STORY-026 the status rule itself is unchanged', () => {
    expect(printedStatus({ flag: null, valueOriginal: '182', refLow: null, refHigh: null, refText: 'Desirable < 200' })).toBe('no_range');
  });
  it.each([null, '', '   '])('STORY-026 control: with no range printed (%j) it is still "no_range"', (refText) => {
    expect(shown({ refText })).toBe('no_range');
  });
  it('STORY-026 control: a printed H or L wins, and a signed result stays "unclear"', () => {
    expect(shown({ refText: 'Desirable < 200', flag: 'H' })).toBe('high');
    expect(shown({ refText: 'Desirable < 200', flag: 'L' })).toBe('low');
    expect(shown({ refText: 'Desirable < 200', valueOriginal: '<150' })).toBe('unclear');
  });
  it('STORY-015 the report list: a checked value has no status and no range line, and keeps its printed range', () => {
    const v: ReviewValue = { id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL', refRangeText: 'Desirable < 200', refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'confirmed' };
    const [listed] = listReportValues([v]);
    expect(listed).toMatchObject({ state: null, range: { kind: 'text', text: 'Desirable < 200' } });
    expect(lineRowOfListed(listed!)).toBeNull();
  });
});
