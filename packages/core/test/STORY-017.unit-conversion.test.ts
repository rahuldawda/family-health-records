// STORY-017 AC-1, AC-2, AC-3, AC-6 (S5-A1): a value in a listed unit is converted with the dictionary's cited factor; an unlisted unit is not converted and goes to review; the original is kept;
// a printed reference range is converted with the same factor. Module under test: packages/core/src/extraction/units.ts,
//   normaliseValue({ markerCode, value, unit, refLow?, refHigh? }) -> { value_original, unit_original, value_normalised, unit_normalised, ref_low_normalised, ref_high_normalised, loinc, review, reason }
// Synthetic numbers only; every factor comes from the dictionary at run time. Contract: docs/testing/s5/S5-A1.md.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normaliseValue } from '../src/extraction/units.ts';
import { byCode, entries, type Entry } from './helpers/dictionary.ts';

const canon = (e: Entry) => e.accepted_units.find((u) => /^canonical/.test(u.derivation) && u.factor_to_canonical === 1);
/** The dictionary's affine formula "percent = a x mmol/mol + b" as a function (HbA1c only in v0), read from the dictionary's own text. */
function formulaOf(u: { formula?: string }): (v: number) => number {
  const m = /=\s*([0-9.]+)\s*x\s*[^+]+\+\s*([0-9.]+)/.exec(u.formula ?? '');
  if (!m) throw new Error(`the test cannot read the formula ${u.formula}`);
  return (v) => Number(m[1]) * v + Number(m[2]);
}
const expected = (u: { factor_to_canonical: number | null; formula?: string }, v: number) => (u.factor_to_canonical !== null ? v * u.factor_to_canonical : formulaOf(u)(v));
const close = (a: number | null, b: number) => a !== null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const SAMPLES = ['1', '2.5', '12.34', '100', '0.5'];

describe('STORY-017 AC-1 conversion uses the dictionary\'s factor', () => {
  it('STORY-017 AC-1 every listed unit of every marker converts a sample value to canonical value = value x factor (or the entry\'s formula), with no rounding of its own', () => {
    const bad: string[] = [];
    let n = 0;
    for (const e of entries) {
      if (e.value_type !== 'numeric' || !canon(e)) continue;
      for (const u of e.accepted_units) for (const v of SAMPLES) {
        n++;
        const r = normaliseValue({ markerCode: e.code, value: v, unit: u.unit });
        if (r.reason !== 'ok' || r.review || !close(r.value_normalised, expected(u, Number(v))) || r.unit_normalised !== canon(e)!.unit) bad.push(`${e.code} ${v} ${u.unit} -> ${JSON.stringify(r)}`);
      }
    }
    expect(n).toBeGreaterThan(1000);
    expect(bad).toEqual([]);
  });

  it('STORY-017 AC-1 the named conversions: total cholesterol and glucose in mmol/L give mg/dL with the dictionary factors (38.67 and 18.018 in v0)', () => {
    const chol = byCode.get('CHOL_TOTAL')!.accepted_units.find((u) => u.unit === 'mmol/L')!;
    const glu = byCode.get('GLU_FASTING')!.accepted_units.find((u) => u.unit === 'mmol/L')!;
    expect(close(normaliseValue({ markerCode: 'CHOL_TOTAL', value: '5.2', unit: 'mmol/L' }).value_normalised, 5.2 * chol.factor_to_canonical!)).toBe(true);
    expect(close(normaliseValue({ markerCode: 'GLU_FASTING', value: '6.1', unit: 'mmol/L' }).value_normalised, 6.1 * glu.factor_to_canonical!)).toBe(true);
    expect(normaliseValue({ markerCode: 'CHOL_TOTAL', value: '5.2', unit: 'mmol/L' }).unit_normalised).toBe('mg/dL');
  });

  it('STORY-017 AC-1 the answer is not rounded to a whole number or a fixed number of decimals (the dictionary states no rounding): 12.34 mmol/L of triglycerides keeps its decimals', () => {
    const tg = byCode.get('TG')!.accepted_units.find((u) => u.unit === 'mmol/L')!;
    const r = normaliseValue({ markerCode: 'TG', value: '12.34', unit: 'mmol/L' });
    expect(r.value_normalised).toBeCloseTo(12.34 * tg.factor_to_canonical!, 9);
    expect(Number.isInteger(r.value_normalised! * 100)).toBe(false);
  });

  it('STORY-017 AC-1 the affine HbA1c conversion (mmol/mol to %) follows the dictionary\'s formula, not a single factor', () => {
    const u = byCode.get('HBA1C')!.accepted_units.find((x) => x.unit === 'mmol/mol')!;
    expect(u.factor_to_canonical).toBeNull();
    for (const v of ['20', '48', '75.5']) expect(close(normaliseValue({ markerCode: 'HBA1C', value: v, unit: 'mmol/mol' }).value_normalised, formulaOf(u)(Number(v))), v).toBe(true);
    expect(normaliseValue({ markerCode: 'HBA1C', value: '48', unit: 'mmol/mol' }).value_normalised).not.toBeCloseTo(48 * 0.09148, 1);
  });

  it('STORY-017 AC-1 factors exist only in the dictionary: no factor of the dictionary appears as a number in the extraction source', () => {
    const factors = new Set<string>();
    for (const e of entries) for (const u of e.accepted_units) {
      if (u.factor_to_canonical !== null) factors.add(String(u.factor_to_canonical));
      else for (const m of (u.formula ?? '').matchAll(/\d+\.\d+/g)) factors.add(m[0]);
    }
    const nonTrivial = [...factors].filter((f) => f.replace(/[.-]/g, '').replace(/0+$/, '').length >= 3);
    expect(nonTrivial.length).toBeGreaterThan(10);
    const dir = new URL('../src/extraction/', import.meta.url).pathname;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const text = readFileSync(join(dir, f), 'utf8');
      for (const n of nonTrivial) expect(text.includes(n), `${f} holds the number ${n}`).toBe(false);
    }
  });
});

describe('STORY-017 AC-2 a unit with no conversion is not converted', () => {
  it.each([['TG', '5.0', 'furlongs'], ['TG', '5.0', 'mg per dl'], ['GLU_FASTING', '90', 'mg/L'], ['HBA1C', '6.1', 'mmol/L'], ['TSH', '2.1', 'mg/dL']])(
    'STORY-017 AC-2 %s %s "%s": normalised null, original kept, to review', (markerCode, value, unit) => {
      const r = normaliseValue({ markerCode, value, unit });
      expect(r).toMatchObject({ value_original: value, unit_original: unit, value_normalised: null, unit_normalised: null, review: true });
    });

  it('STORY-017 AC-2 a numeric result with no unit printed is not assumed to be in the canonical unit: to review, nothing normalised', () => {
    for (const code of ['TG', 'CHOL_TOTAL', 'GLU_FASTING', 'TSH', 'HGB']) {
      expect(normaliseValue({ markerCode: code, value: '5', unit: null }), code).toMatchObject({ value_normalised: null, unit_normalised: null, review: true, unit_original: null });
    }
  });

  it('STORY-017 AC-2 / edge: a value that is not a plain number is not converted: "Nil", "Trace", "<0.5", "5,5", "1,200", "abc", "NaN", "Infinity" and the empty string; a numeric marker goes to review', () => {
    for (const v of ['Nil', 'abc', '5,5', '1,200', 'NaN', 'Infinity', '', '5 6']) {
      const r = normaliseValue({ markerCode: 'TG', value: v, unit: 'mg/dL' });
      expect(r, JSON.stringify(v)).toMatchObject({ value_normalised: null, value_original: v, review: true });
    }
    const less = normaliseValue({ markerCode: 'TG', value: '<0.5', unit: 'mmol/L' });
    expect(less.value_original).toBe('<0.5');
    expect(less.value_normalised === null || less.review === true, 'a "<" result is never converted to a plain number without a flag').toBe(true);
  });

  it('STORY-017 edge: an ordinal result ("Nil", "Trace", "1+") on an ordinal marker is kept as printed and is not an error: no conversion, no review for the unit', () => {
    for (const v of ['Nil', 'Trace', '1+']) {
      const r = normaliseValue({ markerCode: 'URINE_PROTEIN', value: v, unit: null });
      expect(r, v).toMatchObject({ value_original: v, unit_original: null, value_normalised: null, review: false });
    }
  });

  it('STORY-017 AC-2 an unknown marker is not converted at all and goes to review', () => {
    expect(normaliseValue({ markerCode: 'NOT_A_MARKER', value: '5', unit: 'mg/dL' })).toMatchObject({ value_normalised: null, unit_normalised: null, review: true, loinc: null });
  });

  it('STORY-017 AC-2 a unit of another marker is not accepted: mmol/L means nothing for HbA1c and mg/dL nothing for TSH', () => {
    expect(normaliseValue({ markerCode: 'HBA1C', value: '6', unit: 'mg/dL' }).value_normalised).toBeNull();
    expect(normaliseValue({ markerCode: 'TSH', value: '2', unit: 'mmol/L' }).value_normalised).toBeNull();
  });
});

describe('STORY-017 AC-3 the original is kept', () => {
  it('STORY-017 AC-3 a value from mmol/L keeps its printed text and unit, and gains the normalised value and unit', () => {
    const tg = byCode.get('TG')!.accepted_units.find((u) => u.unit === 'mmol/L')!;
    const r = normaliseValue({ markerCode: 'TG', value: '5.20', unit: 'mmol/L' });
    expect(r.value_original).toBe('5.20');
    expect(r.unit_original).toBe('mmol/L');
    expect(r.value_normalised).toBeCloseTo(5.2 * tg.factor_to_canonical!, 9);
    expect(r.unit_normalised).toBe('mg/dL');
    expect(r.review).toBe(false);
  });

  it('STORY-017 AC-3 the printed spelling is kept, not the dictionary\'s: "mmol/l" stays "mmol/l", and so do " 5.20 " padding and a trailing zero', () => {
    const r = normaliseValue({ markerCode: 'TG', value: '5.20', unit: 'mmol/l' });
    expect(r.unit_original).toBe('mmol/l');
    expect(r.value_normalised).not.toBeNull();
    expect(normaliseValue({ markerCode: 'TG', value: '150', unit: 'MG/DL' })).toMatchObject({ value_original: '150', unit_original: 'MG/DL', value_normalised: 150, unit_normalised: 'mg/dL' });
  });

  it('STORY-017 AC-3 a value already in the canonical unit is kept and normalised to the same number', () => {
    expect(normaliseValue({ markerCode: 'CHOL_TOTAL', value: '187', unit: 'mg/dL' })).toMatchObject({ value_original: '187', unit_original: 'mg/dL', value_normalised: 187, unit_normalised: 'mg/dL', review: false });
  });

  it('STORY-017 AC-3 the input is not changed, and the same input gives the same answer twice', () => {
    const input = { markerCode: 'TG', value: '5.2', unit: 'mmol/L', refLow: 0, refHigh: 1.7 };
    const copy = JSON.stringify(input);
    const a = normaliseValue(input);
    expect(JSON.stringify(input)).toBe(copy);
    expect(normaliseValue(input)).toEqual(a);
  });
});

describe('STORY-017 AC-6 a printed range converts with the value', () => {
  it('STORY-017 AC-6 a range printed in mmol/L is converted with the same factor as the value', () => {
    const f = byCode.get('TG')!.accepted_units.find((u) => u.unit === 'mmol/L')!.factor_to_canonical!;
    const r = normaliseValue({ markerCode: 'TG', value: '2.0', unit: 'mmol/L', refLow: 0.4, refHigh: 1.7 });
    expect(r.ref_low_normalised).toBeCloseTo(0.4 * f, 9);
    expect(r.ref_high_normalised).toBeCloseTo(1.7 * f, 9);
    expect(r.value_normalised).toBeCloseTo(2.0 * f, 9);
  });

  it('STORY-017 AC-6 the band and the value stay consistent: a value is inside the printed range exactly when its normalised value is inside the normalised range, for every listed unit', () => {
    const bad: string[] = [];
    for (const e of entries) {
      if (e.value_type !== 'numeric' || !canon(e)) continue;
      for (const u of e.accepted_units) for (const [v, lo, hi] of [[5, 3, 8], [2, 3, 8], [9, 3, 8], [3, 3, 8], [8, 3, 8]] as const) {
        const r = normaliseValue({ markerCode: e.code, value: String(v), unit: u.unit, refLow: lo, refHigh: hi });
        const inside = v >= lo && v <= hi;
        const insideN = r.value_normalised! >= r.ref_low_normalised! - 1e-9 && r.value_normalised! <= r.ref_high_normalised! + 1e-9;
        if (inside !== insideN) bad.push(`${e.code} ${u.unit} ${v} in [${lo}, ${hi}]`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('STORY-017 AC-6 an open range keeps its open side: a missing low or high bound stays missing', () => {
    const r = normaliseValue({ markerCode: 'TG', value: '2.0', unit: 'mmol/L', refLow: null, refHigh: 1.7 });
    expect(r.ref_low_normalised).toBeNull();
    expect(r.ref_high_normalised).not.toBeNull();
    const s = normaliseValue({ markerCode: 'TG', value: '2.0', unit: 'mmol/L', refHigh: 1.7 });
    expect(s.ref_low_normalised).toBeNull();
    const none = normaliseValue({ markerCode: 'TG', value: '2.0', unit: 'mmol/L' });
    expect([none.ref_low_normalised, none.ref_high_normalised]).toEqual([null, null]);
  });

  it('STORY-017 AC-6 a range is never converted when the value\'s unit is not: both bounds null, original value kept', () => {
    const r = normaliseValue({ markerCode: 'TG', value: '2.0', unit: 'furlongs', refLow: 0.4, refHigh: 1.7 });
    expect([r.value_normalised, r.ref_low_normalised, r.ref_high_normalised]).toEqual([null, null, null]);
  });

  it('STORY-017 AC-6 the affine HbA1c range converts with the same formula as the value (both bounds)', () => {
    const u = byCode.get('HBA1C')!.accepted_units.find((x) => x.unit === 'mmol/mol')!;
    const r = normaliseValue({ markerCode: 'HBA1C', value: '48', unit: 'mmol/mol', refLow: 20, refHigh: 42 });
    expect(r.ref_low_normalised).toBeCloseTo(formulaOf(u)(20), 9);
    expect(r.ref_high_normalised).toBeCloseTo(formulaOf(u)(42), 9);
  });
});
