// STORY-014, STORY-025: High, Low and In range come from the printed number against the printed range, in the printed unit (clinical ruling, 23 Dec 2026). Synthetic numbers.
import { describe, expect, it } from 'vitest';
import { outOfRange, parseValueRow, printedNumber, printedStatus, valueCounts } from '../src/insights/index.ts';

const row = (o: Record<string, unknown> = {}) => parseValueRow({
  document_id: 'd1', verification_status: 'confirmed', flag: null, value_original: '3.7', value_normalised: 143.1, ref_low: null, ref_high: 4.1, ref_range_text: '< 4.1', ...o,
})!;

describe('STORY-014 the printed number decides against the printed range', () => {
  it('STORY-014 LDL 3.7 mmol/L with the range "< 4.1" is in range', () => {
    expect(printedStatus({ flag: null, valueOriginal: '3.7', refLow: null, refHigh: 4.1, refText: '< 4.1' })).toBe('in_range');
    expect(printedStatus({ flag: null, valueOriginal: '4.4', refLow: null, refHigh: 4.1, refText: '< 4.1' })).toBe('high');
  });
  it('STORY-014 a number that is missing or not plain never decides; the printed flag still does', () => {
    for (const text of [null, '', ' ', '<1.5', '1,50', 'trace']) { // '<1.5' against 1 to 2 cannot be judged; a certain one is (STORY-026.dev-censored-values)
      expect(printedNumber(text), String(text)).toBeNull();
      expect(printedStatus({ flag: null, valueOriginal: text, refLow: 1, refHigh: 2 }), String(text)).toBe(text === '<1.5' ? 'unclear' : 'no_range');
      expect(printedStatus({ flag: 'H', valueOriginal: text, refLow: 1, refHigh: 2 }), String(text)).toBe('high');
    }
    expect(printedNumber(' 142 ')).toBe(142);
    expect(printedNumber('1,50,000')).toBe(150000);
  });
});

describe('STORY-025 the out-of-range count follows the same rule', () => {
  it('STORY-025 a converted value is counted by what the report printed, not by the converted number', () => {
    expect(outOfRange(row())).toBeNull();
    expect(valueCounts([row(), row({ value_original: '4.4', value_normalised: 170.1 })]).get('d1')).toMatchObject({ checked: 2, out: 1, outHigh: 1, outLow: 0 });
  });
  it('STORY-025 a strict bound is exclusive: 200 against "< 200" is high, 200 against "150 - 200" is not', () => {
    expect(outOfRange(row({ value_original: '200', value_normalised: 200, ref_high: 200, ref_range_text: '< 200' }))).toBe('high');
    expect(outOfRange(row({ value_original: '200', value_normalised: 200, ref_low: 150, ref_high: 200, ref_range_text: '150 - 200' }))).toBeNull();
  });
  it('STORY-025 the printed flag wins; an unknown flag word leaves it to the range; neither means never counted', () => {
    for (const f of ['H', 'hh', 'High', '(H)', '\u2191']) expect(outOfRange(row({ flag: f })), f).toBe('high');
    for (const f of ['L', 'll', 'Low', '(L)', '\u2193']) expect(outOfRange(row({ flag: f })), f).toBe('low');
    expect(outOfRange(row({ flag: 'odd', value_original: '4.4' }))).toBe('high');
    expect(outOfRange(row({ flag: 'odd' }))).toBeNull();
    expect(outOfRange(row({ ref_high: null, ref_range_text: null, value_original: '99' }))).toBeNull();
  });
});
