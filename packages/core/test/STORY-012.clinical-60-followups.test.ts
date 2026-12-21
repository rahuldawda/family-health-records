// STORY-012 (S5-A2), follow-ups of the clinical re-check of #60 (non-blocking items 1 and 2). Synthetic rows only. Modules: src/extraction/parse.ts, extract.ts.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { parsePage } from '../src/extraction/parse.ts';
import { byCode } from './helpers/dictionary.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const extract = (row: Row) => extractValues([pageOf([row])]);
const line = (name: string, value: string, unit: string, range = '') => `${name} ${value} ${unit}${range ? ` ${range}` : ''}`;

describe('STORY-012 follow-up 1: a value that looks like a unit slip is not normalised', () => {
  const wbc = byCode.get('WBC')!;
  const countUnits = wbc.accepted_units.filter((u) => u.factor_to_canonical === 1).map((u) => u.unit);
  const thousandUnits = wbc.accepted_units.filter((u) => u.factor_to_canonical === Math.max(...wbc.accepted_units.map((x) => x.factor_to_canonical ?? 1))).map((u) => u.unit);

  it('STORY-012 follow-up 1: 7.5 in any single-cell unit is flagged for review and has no normalised value or unit (it would be 1000 times too small)', () => {
    for (const unit of countUnits) for (const make of [() => cells('Total WBC Count', '7.5', unit), () => line('Total WBC Count', '7.5', unit)]) {
      const [v] = extract(make());
      expect(v, unit).toMatchObject({ marker_code: 'WBC', review: true, chart_eligible: false, value_normalised: null, unit_normalised: null, review_reason: 'unit_plausibility' });
      expect(v!.value_original).toBe('7.5');
      expect(v!.unit_original).toBe(unit);
    }
  });

  it('STORY-012 follow-up 1: the same number in a thousands unit, and a count of thousands of cells, are normalised as before', () => {
    for (const unit of thousandUnits) expect(extract(cells('Total WBC Count', '7.5', unit))[0]!.value_normalised, unit).not.toBeNull();
    expect(extract(cells('Total WBC Count', '7500', '/cumm'))[0]).toMatchObject({ value_normalised: 7500, review_reason: null });
  });
});

describe('STORY-012 follow-up 2: a reversed range keeps the row, with no range, for review', () => {
  const rows: [string, () => Row][] = [
    ['one cell per field', () => cells('Hemoglobin', '13.2', 'g/dL', '17.0 - 13.0')],
    ['the whole line as one item', () => line('Hemoglobin', '13.2', 'g/dL', '17.0 - 13.0')],
  ];
  it.each(rows)('STORY-012 follow-up 2: "17.0 - 13.0" (%s) is kept, with no range and a review reason', (_how, make) => {
    const parsed = parsePage(pageOf([make()]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ marker_code: 'HGB', value: 13.2, ref_range_text: null, ref_low: null, ref_high: null });
    expect(parsed[0]!.raw_text).toContain('17.0 - 13.0');
    const [v] = extract(make());
    expect(v).toMatchObject({ marker_code: 'HGB', value_original: '13.2', ref_range_text: null, ref_low: null, ref_high: null, review: true, chart_eligible: false, verification_status: 'pending', review_reason: 'range_reversed' });
    expect(v!.raw_text).toContain('17.0 - 13.0');
  });
  it('STORY-012 follow-up 2: a range the right way round is read as before', () => {
    expect(extract(cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'))[0]).toMatchObject({ ref_range_text: '13.0 - 17.0', ref_low: 13, ref_high: 17, review_reason: null });
  });
});
