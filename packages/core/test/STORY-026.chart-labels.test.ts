// STORY-026 / STORY-027 (S5-B7 design round, H4): the direct end labels stay inside the plot where the chart opens and never share a spot; the year slot holds a four-digit label at the Calm text size.
import { describe, expect, it } from 'vitest';
import { CHART_SIZES, MIN_YEAR_SLOT, layoutChart } from '../src/insights/chart-geometry.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

let n = 0;
const row = (o: Partial<ChartRow>): ChartRow => ({
  id: `v-${++n}`, profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'LDL_C', value_normalised: 100, unit_normalised: 'mg/dL', value_original: '100', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-03-01', verification_status: 'confirmed', source_deleted: false, ...o,
});
const series = buildSeries([
  row({ marker_code: 'HDL_C', value_normalised: 52, taken_on: '2025-03-01' }), row({ marker_code: 'LDL_C', value_normalised: 54, taken_on: '2026-03-01' }),
  row({ marker_code: 'CHOL_TOTAL', value_normalised: 180, taken_on: '2014-03-01' }), row({ marker_code: 'CHOL_TOTAL', value_normalised: 182, taken_on: '2026-01-01' }),
]);

describe('STORY-026 H4 end labels', () => {
  const l = layoutChart(series, { width: 300, height: 320, pxPerYear: 56, scale: 'calm' });
  it('STORY-027 H4 every label is anchored at the end of the plot, so the opening window shows it whole', () => {
    expect(l.endLabels).toHaveLength(3);
    for (const e of l.endLabels) { expect(e.x).toBe(l.scrollWidth); expect(e.y).toBeGreaterThanOrEqual(l.plot.top); }
  });
  it('STORY-027 H4 two labels never share a line: HDL and LDL end at least one text height apart', () => {
    const ys = l.endLabels.map((e) => e.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThanOrEqual(CHART_SIZES.calm.text);
  });
  it('STORY-026 H4 a year label fits its slot at the Calm size (four digits at about 0.6 em)', () => {
    expect(MIN_YEAR_SLOT).toBeGreaterThanOrEqual(4 * CHART_SIZES.calm.text * 0.6);
  });
});

describe('STORY-026 M1 an upper-only band has room below its limit', () => {
  it('STORY-026 M1 the value axis starts below the limit, so part of the band is drawn', () => {
    const s = buildSeries([row({ value_normalised: 130, taken_on: '2020-01-01' }), row({ value_normalised: 140, taken_on: '2021-01-01' })]);
    const l = layoutChart(s, { width: 300, height: 300, pxPerYear: 56, scale: 'standard' });
    expect(l.yDomain.min).toBeLessThan(100);
    const b = l.bands.find((x) => x.high === 100)!;
    expect(Math.abs(b.bottom - b.top)).toBeGreaterThan(0);
  });
});
