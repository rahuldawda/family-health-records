// STORY-014, STORY-015: beside a printed range or reference that decides nothing there is no range status at all (design section 125): a result in words, and a number beside a range the parser did not read.
// It is not High or Low, and "No range on report" would not be true. Synthetic.
import { describe, expect, it } from 'vitest';
import { shownStatus } from '../src/insights/printed-status.ts';
import { listReportValues } from '../src/insights/report-value-list.ts';

const judge = (valueOriginal: string | null, o: { flag?: string | null; refLow?: number | null; refHigh?: number | null; refText?: string | null } = {}) =>
  shownStatus({ flag: null, valueOriginal, refLow: null, refHigh: null, ...o });

describe('STORY-015 which results show no range status', () => {
  it.each([
    ['Nil beside Nil', 'Nil', { refText: 'Nil' }],
    ['a word beside numbers', 'trace', { refLow: 1, refHigh: 2 }],
    ['a graded result', '1+', { refText: 'Nil' }],
    ['a count range', '2-4', { refLow: 0, refHigh: 5, refText: '0-5' }],
    ['a decimal comma', '1,5', { refLow: 1, refHigh: 2 }],
  ])('STORY-015 %s: none', (_n, value, o) => {
    expect(judge(value, o)).toBeNull();
  });
  it('STORY-015 nothing printed to set it beside: "No range on report" stays', () => {
    expect(judge('Nil')).toBe('no_range');
    expect(judge('Nil', { refText: '  ' })).toBe('no_range');
  });
  it('STORY-014 a printed H or L wins; numbers and signed results are judged by the range', () => {
    expect(judge('Positive', { flag: 'H', refText: 'Negative' })).toBe('high');
    expect(judge('trace', { flag: 'L', refLow: 1, refHigh: 2 })).toBe('low');
    expect(judge('1.5', { refLow: 1, refHigh: 2 })).toBe('in_range');
    expect(judge('1,50,000', { refLow: 100000, refHigh: 400000 })).toBe('in_range');
    expect(judge('<50', { refHigh: 100, refText: '40 - 100' })).toBe('unclear');
    expect(judge('185', { refText: 'Desirable: under 200' })).toBeNull();
    expect(judge(null, { refLow: 1, refHigh: 2 })).toBeNull();
  });
  it('STORY-015 the report list carries no status for such a value and keeps its result and reference', () => {
    const row = { id: 'v1', status: 'auto_accepted', markerCode: 'URINE_GLUCOSE', rawText: 'Urine Glucose', valueOriginal: 'Nil', unitOriginal: null, unitNormalised: null, refLow: null, refHigh: null, refRangeText: 'Nil', flag: null, pageNo: 1, bbox: null };
    expect(listReportValues([row as never])[0]).toMatchObject({ value: 'Nil', state: null, unverified: true, waiting: false, range: { kind: 'text', text: 'Nil' } });
  });
});
