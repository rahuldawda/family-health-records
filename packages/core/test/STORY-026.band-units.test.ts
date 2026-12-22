// STORY-026 AC-1, STORY-094 (S5-B6 developer tests): lab_values stores ref_low and ref_high as printed, in unit_original. Status and band must never mix units.
import { describe, expect, it } from 'vitest';
import { normaliseValue } from '../src/extraction/units.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

const row = (o: Partial<ChartRow>): ChartRow => ({
  id: 'v-1', profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'CHOL_TOTAL', value_normalised: 212, unit_normalised: 'mg/dL', value_original: '212', unit_original: 'mg/dL',
  ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: '2024-01-01', verification_status: 'confirmed', source_deleted: false, ...o,
});

describe('STORY-026 the band and the status use one unit', () => {
  it('STORY-026 an mmol/L report shown in mg/dL: the status compares in mmol/L, the band is converted with the dictionary factor', () => {
    const v = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '5.2', unit: 'mmol/L' });
    const hi = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '5.17', unit: 'mmol/L' });
    const p = buildSeries([row({ value_original: '5.2', unit_original: 'mmol/L', value_normalised: v.value_normalised, ref_high: 5.17, ref_range_text: '< 5.17' })])[0]!.points[0]!;
    expect(p.unit).toBe('mg/dL');
    expect(p.status).toBe('high'); // 5.2 > 5.17 in mmol/L
    expect(p.band!.low).toBeNull();
    expect(p.band!.high).toBeCloseTo(hi.value_normalised!, 0);
    expect(p.band!.high!).toBeGreaterThan(190);
  });
  it('STORY-026 a value inside its mmol/L range is in range, whatever the mg/dL numbers say', () => {
    const v = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '4.9', unit: 'mmol/L' });
    expect(buildSeries([row({ value_original: '4.9', unit_original: 'mmol/L', value_normalised: v.value_normalised, ref_high: 5.17 })])[0]!.points[0]!.status).toBe('in_range');
  });
  it('STORY-026 an mg/dL report shown in mg/dL keeps its printed band', () => {
    const p = buildSeries([row({ ref_low: 100, ref_high: 200 })])[0]!.points[0]!;
    expect(p.band).toEqual({ low: 100, high: 200 });
    expect(p.status).toBe('high');
  });
  it('STORY-026 an unknown unit gives no band (the printed range text stays on the row) and a status from the flag or the printed numbers only', () => {
    const p = buildSeries([row({ value_original: '5.2', unit_original: 'furlongs', value_normalised: 201, unit_normalised: 'mg/dL', ref_high: 5.17 })])[0]!.points[0]!;
    expect(p.band).toBeNull();
    expect(p.status).toBe('high');
  });
});
