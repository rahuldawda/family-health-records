// STORY-094 AC1 rounding (S5-B6, core): how many digits a displayed value shows. Plan: docs/testing/s5/S5-B6.md ("The dictionary field display_decimals").
// Rule: `display_decimals` on a dictionary entry (conventions.display_decimals: round half away from zero) wins. Without it (team lead, 21 Dec 2026, a display rule and not a medical claim; the stored value is unchanged):
// a CONVERTED value shows the same number of significant figures as the value the report printed, with a minimum of 3; an UNCONVERTED value shows exactly the decimals printed.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/display-unit.ts
//   significantFigures(printed: string): number                                   digits from the first non-zero digit to the last digit ('0.9' 1, '5.2' 2, '180' 3, '5.20' 3, '0.05' 1, '1000' 4)
//   formatDisplay(value: number, o: { printed: string; converted: boolean; displayDecimals?: number | null }): string
//   displayValue(row) -> { text } as in STORY-094.display-unit.test.ts: `text` is formatDisplay with the marker's display_decimals from the dictionary
import { describe, expect, it } from 'vitest';
import { normaliseValue } from '../src/extraction/units.ts';
import { displayValue, formatDisplay, significantFigures } from '../src/insights/display-unit.ts';
import { entries } from './helpers/dictionary.ts';

describe('STORY-094 significant figures of a printed value', () => {
  it.each([['0.9', 1], ['5.2', 2], ['180', 3], ['5.20', 3], ['0.05', 1], ['1000', 4], ['212', 3], ['12.5', 3], ['0.090', 2]] as const)('STORY-094 %s has %i significant figures', (printed, n) => expect(significantFigures(printed)).toBe(n));
});

describe('STORY-094 the team lead\'s three examples (converted values, no display_decimals)', () => {
  it('STORY-094 example 1: 5.2 mmol/L total cholesterol shows 201 mg/dL (2 figures printed, minimum 3)', () => {
    const n = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '5.2', unit: 'mmol/L' });
    const d = displayValue({ marker_code: 'CHOL_TOTAL', value_original: '5.2', unit_original: 'mmol/L', value_normalised: n.value_normalised, unit_normalised: n.unit_normalised });
    expect(d.text).toBe('201');
    expect(d.unit).toBe('mg/dL');
    expect(d.value).toBeCloseTo(n.value_normalised!, 9);
  });
  it('STORY-094 example 2: 0.9 mg/dL shown in micromoles per litre is 79.6 (79.56 at 3 figures)', () => {
    expect(formatDisplay(79.56, { printed: '0.9', converted: true })).toBe('79.6');
  });
  it('STORY-094 example 3: 180 mg/dL shown in millimoles per litre is 4.65 (4.6548 at 3 figures)', () => {
    expect(formatDisplay(4.6548, { printed: '180', converted: true })).toBe('4.65');
  });
  it('STORY-094 the minimum of 3 is a minimum, not a maximum: a printed value with 5 figures gives 5 figures', () => {
    expect(formatDisplay(201.0804, { printed: '5.2000', converted: true })).toBe('201.08');
  });
  it('STORY-094 a small converted value keeps 3 significant figures: 0.012345 from a printed 5 shows 0.0123', () => {
    expect(formatDisplay(0.012345, { printed: '5', converted: true })).toBe('0.0123');
  });
});

describe('STORY-094 an unconverted value shows exactly the decimals printed', () => {
  it.each([['5.60', 5.6, '5.60'], ['212', 212, '212'], ['5.2', 5.2, '5.2'], ['0.090', 0.09, '0.090'], ['7', 7, '7']] as const)('STORY-094 printed %s is shown as %s', (printed, value, shown) => {
    expect(formatDisplay(value, { printed, converted: false })).toBe(shown);
  });
});

describe('STORY-094 display_decimals wins: half away from zero, decimal-safe', () => {
  it.each([[6.04, '6.0'], [6.05, '6.1'], [6.049999, '6.0'], [5.95, '6.0'], [6, '6.0'], [1.15, '1.2'], [1.25, '1.3']] as const)('STORY-094 HbA1c style (1 decimal): %f shows %s', (v, shown) => {
    expect(formatDisplay(v, { printed: '6.1', converted: false, displayDecimals: 1 })).toBe(shown);
  });
  it('STORY-094 half away from zero at 0 decimals: 2.5 gives 3, 0.5 gives 1, and -2.5 gives -3 (not banker\'s rounding)', () => {
    expect(formatDisplay(2.5, { printed: '2.5', converted: false, displayDecimals: 0 })).toBe('3');
    expect(formatDisplay(0.5, { printed: '0.5', converted: false, displayDecimals: 0 })).toBe('1');
    expect(formatDisplay(-2.5, { printed: '-2.5', converted: false, displayDecimals: 0 })).toBe('-3');
  });
  it('STORY-094 the 1.005 case: two decimals gives 1.01, not the binary 1.00', () => {
    expect(formatDisplay(1.005, { printed: '1.005', converted: false, displayDecimals: 2 })).toBe('1.01');
  });
  it('STORY-094 display_decimals wins over the significant-figure rule on a converted value too', () => {
    expect(formatDisplay(6.0549, { printed: '42', converted: true, displayDecimals: 1 })).toBe('6.1');
  });
});

describe('STORY-094 the dictionary decides who has display_decimals', () => {
  const withField = entries.filter((e) => (e as unknown as { display_decimals?: number }).display_decimals !== undefined);
  it('STORY-094 HbA1c shown from a printed 6.05 has one decimal (the dictionary field), converted or not', () => {
    const row = { marker_code: 'HBA1C', value_original: '6.05', unit_original: '%', value_normalised: 6.05, unit_normalised: '%' };
    expect(displayValue(row).text).toBe('6.1');
  });
  it('STORY-094 a marker without the field is not rounded by the field: total cholesterol printed 212.4 mg/dL shows 212.4', () => {
    expect(withField.map((e) => e.code)).not.toContain('CHOL_TOTAL');
    const row = { marker_code: 'CHOL_TOTAL', value_original: '212.4', unit_original: 'mg/dL', value_normalised: 212.4, unit_normalised: 'mg/dL' };
    expect(displayValue(row).text).toBe('212.4');
  });
  it('STORY-094 rounding never changes the stored value: the value returned is the stored number', () => {
    const row = { marker_code: 'HBA1C', value_original: '6.05', unit_original: '%', value_normalised: 6.05, unit_normalised: '%' };
    expect(displayValue(row).value).toBe(6.05);
  });
});
