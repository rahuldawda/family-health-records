// STORY-094 AC1, AC2 (core half), AC3, AC4, AC5 (S5-B6, core): the display unit. Table-driven from the dictionary: no conversion factor is typed in this file. Plan: docs/testing/s5/S5-B6.md.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/display-unit.ts
//   export interface DisplayInput { marker_code: string | null; value_original: string | null; unit_original: string | null; value_normalised: number | null; unit_normalised: string | null }
//   displayValue(row: DisplayInput): { value: number | null; text: string; unit: string; reported: { text: string; unit: string }; converted: boolean; review: boolean }
//     value: the number shown (the stored normalised value; the rounding is in `text`); unit: the unit shown; reported: the value and unit as the report printed them ("Reported as <text> <unit>");
//     converted: true when the shown value is not the printed one; review: true when the unit could not be converted (the value is shown as reported and goes to review, never silently converted).
// Rounding of `text` is tested in STORY-094.display-rounding.test.ts. The conversion itself is the stored `value_normalised` (S5-A1 normaliseValue); this file checks what is shown.
import { describe, expect, it } from 'vitest';
import { normaliseValue } from '../src/extraction/units.ts';
import { displayValue } from '../src/insights/display-unit.ts';
import { entries } from './helpers/dictionary.ts';

const rowOf = (code: string, value: string, unit: string) => {
  const n = normaliseValue({ markerCode: code, value, unit });
  return { marker_code: code, value_original: value, unit_original: unit, value_normalised: n.value_normalised, unit_normalised: n.unit_normalised };
};
const convertible = entries.flatMap((e) => (e.canonical_unit === 'mg/dL' ? e.accepted_units.filter((u) => u.unit !== 'mg/dL' && u.factor_to_canonical !== null).map((u) => ({ e, u })) : []));
const noMgdl = entries.filter((e) => e.canonical_unit !== 'mg/dL' && !e.accepted_units.some((u) => u.unit === 'mg/dL'));

describe('STORY-094 AC1 a value reported in another unit is shown in mg/dL, with the dictionary factor', () => {
  it('STORY-094 AC1 the table is not empty: at least ten (marker, unit) pairs convert to mg/dL', () => {
    expect(convertible.length).toBeGreaterThanOrEqual(10);
  });
  it.each(convertible.map(({ e, u }) => [e.code, u.unit, u.factor_to_canonical!] as const))('STORY-094 AC1 %s reported in %s is shown in mg/dL as the value times the dictionary factor', (code, unit, factor) => {
    const d = displayValue(rowOf(code, '5.2', unit));
    expect(d.unit).toBe('mg/dL');
    expect(d.value).toBeCloseTo(5.2 * factor, 6);
    expect(d.converted).toBe(true);
    expect(d.review).toBe(false);
  });
  it('STORY-094 AC1 a value already in mg/dL is shown as it was printed, not converted', () => {
    const d = displayValue(rowOf('CHOL_TOTAL', '212', 'mg/dL'));
    expect(d.value).toBe(212);
    expect(d.unit).toBe('mg/dL');
    expect(d.converted).toBe(false);
    expect(d.text).toBe('212');
  });
});

describe('STORY-094 AC2 (core half) the original value and unit are kept and offered as "Reported as"', () => {
  it.each(convertible.slice(0, 12).map(({ e, u }) => [e.code, u.unit] as const))('STORY-094 AC2 %s in %s: the reported text and unit are exactly what the report printed', (code, unit) => {
    const d = displayValue(rowOf(code, '5.20', unit));
    expect(d.reported).toEqual({ text: '5.20', unit });
  });
  it('STORY-094 AC2 the printed unit is kept in the form printed (a micro sign stays a micro sign)', () => {
    const d = displayValue(rowOf('CREAT', '79.6', 'µmol/L'));
    expect(d.reported.unit).toBe('µmol/L');
    expect(d.unit).toBe('mg/dL');
  });
});

describe('STORY-094 AC3 a marker with no mg/dL form is shown in its dictionary unit, unchanged', () => {
  it('STORY-094 AC3 the table is not empty: counts, percentages, ratios and enzymes are covered', () => {
    expect(noMgdl.length).toBeGreaterThanOrEqual(20);
  });
  it.each(noMgdl.map((e) => [e.code, e.canonical_unit] as const))('STORY-094 AC3 %s printed in %s is shown as printed, in that unit, not converted', (code, unit) => {
    const d = displayValue(rowOf(code, '12.5', unit));
    expect(d.unit).toBe(unit);
    expect(d.converted).toBe(false);
    expect(d.text).toBe('12.5');
    expect(d.review).toBe(false);
  });
});

describe('STORY-094 AC4 a trend that mixes mg/dL and mmol/L reports is in mg/dL on one axis', () => {
  it('STORY-094 AC4 three cholesterol reports (mmol/L, mg/dL, mmol/L) all display in mg/dL', () => {
    const rows = [rowOf('CHOL_TOTAL', '5.2', 'mmol/L'), rowOf('CHOL_TOTAL', '212', 'mg/dL'), rowOf('CHOL_TOTAL', '4.9', 'mmol/L')];
    const shown = rows.map(displayValue);
    expect(new Set(shown.map((s) => s.unit))).toEqual(new Set(['mg/dL']));
    expect(shown[0]!.value!).toBeGreaterThan(190);
    expect(shown[1]!.value).toBe(212);
  });
});

describe('STORY-094 AC5 a unit the dictionary cannot convert is shown as reported and goes to review', () => {
  it('STORY-094 AC5 an unlisted unit: the printed value and unit are shown, nothing is converted, review is true', () => {
    const d = displayValue(rowOf('CHOL_TOTAL', '5.2', 'furlongs/fortnight'));
    expect(d.value).toBeNull();
    expect(d.text).toBe('5.2');
    expect(d.unit).toBe('furlongs/fortnight');
    expect(d.converted).toBe(false);
    expect(d.review).toBe(true);
  });
  it('STORY-094 AC5 a missing unit: shown as printed with review', () => {
    const d = displayValue({ marker_code: 'CHOL_TOTAL', value_original: '5.2', unit_original: null, value_normalised: null, unit_normalised: null });
    expect(d.text).toBe('5.2');
    expect(d.review).toBe(true);
    expect(d.converted).toBe(false);
  });
  it('STORY-094 AC5 an unknown marker is shown as printed with review', () => {
    const d = displayValue({ marker_code: null, value_original: '7', unit_original: 'mg/dL', value_normalised: null, unit_normalised: null });
    expect(d.text).toBe('7');
    expect(d.unit).toBe('mg/dL');
    expect(d.review).toBe(true);
  });
  it.each(['µmol/L', 'umol/L', 'UMOL/L', 'μmol/L'])('STORY-094 AC5 the unit written %s is recognised, not sent to review', (unit) => {
    const d = displayValue(rowOf('CREAT', '79.6', unit));
    expect(d.review).toBe(false);
    expect(d.unit).toBe('mg/dL');
  });
  it('STORY-094 AC5 a value that is not a number (Trace, Positive) on a text marker is shown as printed and is not a review', () => {
    const d = displayValue({ marker_code: 'URINE_GLUCOSE', value_original: 'Trace', unit_original: null, value_normalised: null, unit_normalised: null });
    expect(d.text).toBe('Trace');
    expect(d.converted).toBe(false);
  });
});
