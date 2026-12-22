// STORY-016 AC-8 (S5-B6, core integration, no I/O): the same test printed under different names becomes one series; different tests never do. Plan: docs/testing/s5/S5-B6.md.
// Runs the real path: matchMarker (S5-A1) -> normaliseValue (S5-A1) -> buildSeries (S5-B6, packages/core/src/insights/series.ts, `ChartRow` as in STORY-026.trend-series.test.ts).
import { describe, expect, it } from 'vitest';
import { matchMarker } from '../src/extraction/matching.ts';
import { normaliseValue } from '../src/extraction/units.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

let n = 0;
/** One printed row, as the extraction would store it and the chart read would return it. */
const printed = (rawName: string, value: string, unit: string, takenOn: string, section = 'Lipid Profile'): ChartRow => {
  const m = matchMarker(rawName, { section, unit });
  const norm = normaliseValue({ markerCode: m.marker_code ?? '', value, unit });
  return { id: `v-${++n}`, profile_id: 'p-1', document_id: `d-${n}`, page_no: 1, marker_code: m.marker_code, value_normalised: norm.value_normalised, unit_normalised: norm.unit_normalised, value_original: value, unit_original: unit,
    ref_low: null, ref_high: null, ref_range_text: null, flag: null, taken_on: takenOn, verification_status: 'confirmed', source_deleted: false };
};

describe('STORY-016 AC-8 one test under two names is one series', () => {
  it('STORY-016 AC-8 a "TG" value from 2016 and a "Triglyceride" value from 2024 for one person are two points on one series', () => {
    const series = buildSeries([printed('TG', '180', 'mg/dL', '2016-04-01'), printed('Triglyceride', '165', 'mg/dL', '2024-04-01')]);
    expect(series).toHaveLength(1);
    expect(series[0]!.points.map((p) => p.date)).toEqual(['2016-04-01', '2024-04-01']);
  });
  it('STORY-016 AC-8 all four spellings of triglyceride in the story land on one series', () => {
    const rows = ['TG', 'Triglyceride', 'Triglycerides', 'TRIGLYCERIDES, SERUM'].map((nm, i) => printed(nm, String(150 + i), 'mg/dL', `20${20 + i}-01-01`));
    const series = buildSeries(rows);
    expect(series).toHaveLength(1);
    expect(series[0]!.points).toHaveLength(4);
  });
  it('STORY-016 AC-8 HDL, LDL and total cholesterol of the same day stay three separate series', () => {
    const rows = [printed('HDL Cholesterol', '42', 'mg/dL', '2024-01-01'), printed('LDL Cholesterol', '120', 'mg/dL', '2024-01-01'), printed('Total Cholesterol', '212', 'mg/dL', '2024-01-01')];
    const series = buildSeries(rows);
    expect(series.map((s) => s.markerCode).sort()).toEqual(['CHOL_TOTAL', 'HDL_C', 'LDL_C']);
    for (const s of series) expect(s.points).toHaveLength(1);
  });
  it('STORY-016 AC-8 a misspelled name from the dictionary lands on its marker, not on a neighbour', () => {
    const series = buildSeries([printed('Triglycride', '170', 'mg/dL', '2019-01-01'), printed('TG', '160', 'mg/dL', '2020-01-01')]);
    expect(series).toHaveLength(1);
  });
  it('STORY-016 AC-8 a value reported in mmol/L and one in mg/dL for one test share the series and the unit', () => {
    const series = buildSeries([printed('Total Cholesterol', '5.2', 'mmol/L', '2016-01-01'), printed('Total Cholesterol', '212', 'mg/dL', '2024-01-01')]);
    expect(series).toHaveLength(1);
    expect(series[0]!.unit).toBe('mg/dL');
  });
  it('STORY-016 AC-8 a name nobody can match has no marker and is not charted', () => {
    expect(buildSeries([printed('Zzyzx Index', '5', 'mg/dL', '2024-01-01')])).toEqual([]);
  });
});
