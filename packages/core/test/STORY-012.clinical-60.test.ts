// STORY-012 AC-3, AC-4, AC-7 (S5-A2), clinical review of #60 (blockers B1, B2, B3, silent drops, WBC unit family). Synthetic rows only.
// Modules under test: src/extraction/parse.ts (parsePage) and src/extraction/extract.ts (extractValues). Nothing here is a medical fact: the WBC cut-off is read from the marker dictionary.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';
import { byCode } from './helpers/dictionary.ts';

const extract = (row: Row) => extractValues([pageOf([row])]);
const line = (name: string, value: string, unit: string) => `${name} ${value} ${unit}`;

describe('STORY-012 AC-3 B1: a decimal comma is never a thousands group (a group never starts with 0)', () => {
  it.each([
    ['Total Cholesterol', '0,200', 'mg/dL', [200, 0.2]],
    ['Platelet Count', '0,500', 'lakhs/cumm', [500, 0.5]],
    ['Total Cholesterol', '00,200', 'mg/dL', [200]],
  ])('STORY-012 AC-3 "%s %s %s" gives no number and a review row', (name, value, unit, bad) => {
    for (const make of [() => cells(name, value, unit), () => line(name, value, unit)] as const) {
      for (const r of parsePage(pageOf([make()]))) { expect(r.value).toBeNull(); expect(bad).not.toContain(r.value); }
      const out = extract(make());
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ value: null, value_normalised: null, review: true, chart_eligible: false, verification_status: 'pending' });
      expect(out[0]!.raw_text).toContain(value);
    }
  });

  it.each([['1,200', 1200], ['1,20,000', 120000], ['10,200', 10200]])('STORY-012 AC-3 "%s" (first group starts with 1-9) is still read as %d', (text, n) => {
    const rows = parsePage(pageOf([cells('Total Cholesterol', text, 'mg/dL')]));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ value_text: text, value: n });
  });
});

describe('STORY-012 AC-3 B2: a spaced qualifier is a qualifier, as the unspaced one is', () => {
  const CASES: [string, string, '<' | '>' | '<=' | '>=', number][] = [['< 0.5', '<0.5', '<', 0.5], ['> 500', '>500', '>', 500], ['>= 13.5', '>=13.5', '>=', 13.5], ['<= 5', '<=5', '<=', 5]];
  const LAYOUTS: [string, (v: string) => Row][] = [
    ['one cell per field', (v) => cells('Total Cholesterol', v, 'mg/dL')],
    ['the whole line as one item', (v) => line('Total Cholesterol', v, 'mg/dL')],
    ['value and unit in one cell', (v) => ({ cells: ['Total Cholesterol', `${v} mg/dL`, '', ''] })],
  ];
  for (const [layout, make] of LAYOUTS) {
    it.each(CASES)(`STORY-012 AC-3 "%s" keeps its qualifier like "%s" (${layout})`, (spaced, plain, q, n) => {
      const a = parsePage(pageOf([make(spaced)])); const b = parsePage(pageOf([make(plain)]));
      expect(a).toHaveLength(1);
      expect(a[0]).toMatchObject({ qualifier: q, value: n, raw_name: 'Total Cholesterol', marker_code: 'CHOL_TOTAL' });
      expect(a[0]!.raw_name).not.toMatch(/[<>=]/); // the sign is never absorbed into the name
      expect(a[0]!.value_text.replace(/\s/g, '')).toBe(plain);
      expect(a[0]).toMatchObject({ qualifier: b[0]!.qualifier, value: b[0]!.value, marker_code: b[0]!.marker_code, unit_text: b[0]!.unit_text });
    });
  }
  it('STORY-012 AC-3 a spaced bound is never charted: it goes to review', () => {
    const [v] = extract(line('Total Cholesterol', '< 200', 'mg/dL'));
    expect(v).toMatchObject({ qualifier: '<', value: 200, chart_eligible: false, review: true, verification_status: 'pending' });
  });
});

describe('STORY-012 AC-4 B3: a bound is never normalised as an exact value', () => {
  it.each(['<200', '< 200', '>500', '> 500', '>=13.5', '<=5'])('STORY-012 AC-4 "%s" has value_normalised null and is not charted', (text) => {
    for (const row of [cells('Total Cholesterol', text, 'mg/dL'), line('Total Cholesterol', text, 'mg/dL')]) {
      const out = extract(row);
      expect(out).toHaveLength(1);
      expect(out[0]!.qualifier).not.toBeNull();
      expect(out[0]).toMatchObject({ value_normalised: null, chart_eligible: false, review: true });
    }
  });
  it('STORY-012 AC-4 an exact value in the same unit does normalise (the rule is about the qualifier only)', () => {
    const [v] = extract(cells('Total Cholesterol', '200', 'mg/dL'));
    expect(v!.qualifier).toBeNull();
    expect(v!.value_normalised).not.toBeNull();
  });
});

describe('STORY-012 AC-3 no silent drops: a result that cannot be read is a review row with its printed text', () => {
  it.each([['5,5'], ['13,5'], ['12,34'], ['1,23']])('STORY-012 AC-3 "%s" produces one review row, no number', (text) => {
    for (const make of [() => cells('Hemoglobin', text, 'g/dL', '13.0 - 17.0'), () => line('Hemoglobin', text, 'g/dL')] as const) {
      const out = extract(make());
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ value: null, value_normalised: null, review: true, chart_eligible: false, verification_status: 'pending' });
      expect(out[0]!.raw_text).toContain(text);
    }
  });
  it('STORY-012 AC-3 the unreadable row does not hide the next row', () => {
    const out = extractValues([pageOf([cells('Hemoglobin', '13,5', 'g/dL'), cells('Total Cholesterol', '200', 'mg/dL')])]);
    expect(out).toHaveLength(2);
    expect(out.find((v) => v.marker_code === 'CHOL_TOTAL')).toMatchObject({ value: 200 });
  });
});

describe('STORY-012 AC-7 the WBC thousands check covers every unit that counts single cells', () => {
  const wbc = byCode.get('WBC')!;
  const thousands = Math.max(...wbc.accepted_units.map((u) => u.factor_to_canonical ?? 1)); // from the dictionary: how many single cells one printed thousand is
  const countUnits = wbc.accepted_units.filter((u) => u.factor_to_canonical === 1).map((u) => u.unit);
  const thousandUnits = wbc.accepted_units.filter((u) => u.factor_to_canonical === thousands).map((u) => u.unit);
  const conf = (value: string, unit: string) => extract(cells('Total WBC Count', value, unit))[0]!;
  const reference = conf(String(thousands * 7.5), '/uL'); // a plausible count printed in single cells

  it('STORY-012 AC-7 the dictionary gives a cut-off above 1 and several count units to check', () => {
    expect(thousands).toBeGreaterThan(1);
    expect(countUnits.length).toBeGreaterThanOrEqual(5);
    expect(reference.marker_code).toBe('WBC');
  });

  it.each([['a typical thousands value', 1 / 200], ['a high one printed in thousands', 1 / 80], ['the largest value below the cut-off', 1 - 1 / thousands]])(
    'STORY-012 AC-7 %s with any count unit is implausible: lower confidence than a count, review, never charted', (_n, share) => {
      const value = String(Math.round(thousands * share * 10) / 10);
      expect(Number(value)).toBeLessThan(thousands);
      for (const unit of countUnits) {
        const v = conf(value, unit);
        expect(v.marker_code, unit).toBe('WBC');
        expect(v.confidence, `${value} ${unit}`).toBeLessThan(reference.confidence);
        expect(v, unit).toMatchObject({ review: true, chart_eligible: false });
      }
    });

  it('STORY-012 AC-7 the same values in a thousands unit are plausible and not penalised', () => {
    for (const unit of thousandUnits) expect(conf('7.5', unit).confidence, unit).toBeGreaterThanOrEqual(reference.confidence);
  });

  it('STORY-012 AC-7 a value at the cut-off or above it in a count unit is not penalised', () => {
    for (const unit of countUnits) {
      expect(conf(String(thousands), unit).confidence, unit).toBeGreaterThanOrEqual(reference.confidence);
      expect(conf(String(thousands * 7.5), unit).confidence, unit).toBeGreaterThanOrEqual(reference.confidence);
    }
  });
});
