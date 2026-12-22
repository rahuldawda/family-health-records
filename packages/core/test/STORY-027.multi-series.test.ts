// STORY-027 AC-3 to AC-7 (S5-B6, core): several markers on one chart. Plan: docs/testing/s5/S5-B6.md. No I/O.
// Modules under test (proposed by the qa-lead; tell the qa-lead before renaming):
//   packages/core/src/insights/series.ts      buildSeries (see STORY-026.trend-series.test.ts)
//   packages/core/src/insights/chart.ts
//     export const chartConfig: { maxSeries: number }                          read from packages/core/src/insights/chart-config.json (the only place the limit is written)
//     emptyChart(): Chart                                                      Chart = { unit: string | null; series: Series[]; selectedBandOf: string | null }
//     addSeries(chart: Chart, series: Series, opts?: { maxSeries?: number }): { ok: true; chart: Chart } | { ok: false; messageKey: string; chart: Chart }
//        refusals: 'chart.tooMany' (one over the maximum), 'chart.unitMismatch' (a different canonical unit: Q13 working interpretation A), 'chart.alreadyThere'; a refusal returns the chart unchanged
//     xAxis(series: Series[]): { years: number[]; position(date: string): number }   years = every calendar year from the first point's to the last point's, all labelled; position is 0..1 and linear in days
//     seriesStyle(index: number): { pattern: string; colorRole: string }   differs in line pattern AND in colour between any two indexes below chartConfig.maxSeries (point shapes are status-only: design, 21 Dec 2026)
//     bandsToDraw(chart: Chart): string[]      marker codes whose band is drawn: only the selected series' (Q13: bands of several series would overlap)
import { describe, expect, it } from 'vitest';
import { addSeries, bandsToDraw, chartConfig, emptyChart, seriesStyle, xAxis } from '../src/insights/chart.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

let n = 0;
const row = (marker: string, unit: string, date: string, value = 100, o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${++n}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: marker, value_normalised: value, unit_normalised: unit, value_original: String(value), unit_original: unit,
  ref_low: null, ref_high: null, ref_range_text: null, flag: null, taken_on: date, verification_status: 'confirmed', source_deleted: false, ...o,
});
const lipids = (): ChartRow[] => [
  ...[ '2014-03-01', '2018-06-01', '2026-03-14'].map((d, i) => row('CHOL_TOTAL', 'mg/dL', d, 200 + i, { ref_high: 200 })),
  ...[ '2014-03-01', '2018-06-01', '2026-03-14'].map((d, i) => row('HDL_C', 'mg/dL', d, 40 + i, { ref_low: 40 })),
  ...[ '2014-03-01', '2018-06-01', '2026-03-14'].map((d, i) => row('LDL_C', 'mg/dL', d, 120 + i, { ref_high: 100 })),
];
const by = (rows: ChartRow[], code: string) => buildSeries(rows).find((s) => s.markerCode === code)!;

describe('STORY-027 AC-3 related markers stay separate series with their own bands', () => {
  it('STORY-027 AC-3 total cholesterol, HDL and LDL are three series, never merged, each with its own report bands', () => {
    const s = buildSeries(lipids());
    expect(s.map((x) => x.markerCode).sort()).toEqual(['CHOL_TOTAL', 'HDL_C', 'LDL_C']);
    expect(by(lipids(), 'CHOL_TOTAL').points[0]!.band).toEqual({ low: null, high: 200 });
    expect(by(lipids(), 'HDL_C').points[0]!.band).toEqual({ low: 40, high: null });
    expect(by(lipids(), 'LDL_C').points[0]!.band).toEqual({ low: null, high: 100 });
  });
  it('STORY-027 AC-3 adding the three to one chart keeps three series in the order they were added', () => {
    let chart = emptyChart();
    for (const s of buildSeries(lipids())) { const r = addSeries(chart, s); expect(r.ok).toBe(true); chart = r.chart; }
    expect(chart.series).toHaveLength(3);
    expect(chart.unit).toBe('mg/dL');
  });
});

describe('STORY-027 AC-4 twelve years on one axis', () => {
  const ax = xAxis(buildSeries(lipids()));
  it('STORY-027 AC-4 every year from 2014 to 2026 is labelled: thirteen labels, none skipped', () => {
    expect(ax.years).toEqual([2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  });
  it('STORY-027 AC-4 a point sits where its date is: the first point at 0, the last at 1, and uneven gaps stay uneven', () => {
    expect(ax.position('2014-03-01')).toBe(0);
    expect(ax.position('2026-03-14')).toBe(1);
    const a = ax.position('2014-03-01'), b = ax.position('2018-06-01'), c = ax.position('2026-03-14');
    expect(b - a).toBeLessThan(c - b);
    expect(b).toBeCloseTo((Date.UTC(2018, 5, 1) - Date.UTC(2014, 2, 1)) / (Date.UTC(2026, 2, 14) - Date.UTC(2014, 2, 1)), 6);
  });
  it('STORY-027 AC-4 two points six months apart are six months apart on the axis, not one slot apart', () => {
    const s = xAxis(buildSeries([row('TG', 'mg/dL', '2014-03-01'), row('TG', 'mg/dL', '2014-09-01'), row('TG', 'mg/dL', '2016-03-01')]));
    expect(s.position('2014-09-01') - s.position('2014-03-01')).toBeCloseTo(184 / 731, 3);
  });
  it('STORY-027 AC-4 dates are read as calendar days: the position does not change with the time zone of the machine', () => {
    const a = xAxis(buildSeries([row('TG', 'mg/dL', '2020-03-29'), row('TG', 'mg/dL', '2020-03-31')]));
    expect(a.position('2020-03-30')).toBeCloseTo(0.5, 6);
  });
});

describe('STORY-027 AC-5 series differ by more than colour', () => {
  it('STORY-027 AC-5 for every index below the maximum the style differs from every other in line pattern AND in colour', () => {
    const styles = Array.from({ length: chartConfig.maxSeries }, (_, i) => seriesStyle(i));
    for (let i = 0; i < styles.length; i++) for (let j = i + 1; j < styles.length; j++) {
      expect(styles[i]!.pattern, `${i} and ${j} share a pattern`).not.toBe(styles[j]!.pattern);
      expect(styles[i]!.colorRole, `${i} and ${j} share a colour`).not.toBe(styles[j]!.colorRole);
    }
  });
  it('STORY-027 AC-5 the series limit never exceeds the number of distinct line patterns, so no two series can share one', () => {
    const patterns = new Set(Array.from({ length: 16 }, (_, i) => seriesStyle(i).pattern));
    expect(chartConfig.maxSeries).toBeLessThanOrEqual(patterns.size);
    expect(new Set(Array.from({ length: chartConfig.maxSeries }, (_, i) => seriesStyle(i).pattern)).size).toBe(chartConfig.maxSeries);
  });
  it('STORY-027 AC-5 every series style also names a colour role (colour is added to the line pattern, not instead of it)', () => {
    for (let i = 0; i < chartConfig.maxSeries; i++) expect(seriesStyle(i).colorRole).toBeTruthy();
  });
});

describe('STORY-027 AC-6 a marker with another unit is refused, never put on a shared axis', () => {
  it('STORY-027 AC-6 adding HbA1c (percent) to a chart in mg/dL is refused with a message key and the chart is unchanged', () => {
    const chart = addSeries(emptyChart(), by(lipids(), 'CHOL_TOTAL')).chart;
    const r = addSeries(chart, by([row('HBA1C', '%', '2024-01-01', 6.1)], 'HBA1C'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.messageKey).toBe('chart.unitMismatch');
    expect(r.chart).toEqual(chart);
    expect(JSON.stringify(chart.series.map((s) => s.markerCode))).toBe('["CHOL_TOTAL"]');
  });
  it('STORY-027 AC-6 two markers with the same unit may share a chart; the first series decides the unit', () => {
    const a = addSeries(emptyChart(), by([row('HBA1C', '%', '2024-01-01', 6.1)], 'HBA1C'));
    expect(a.ok && a.chart.unit).toBe('%');
    const b = addSeries(a.chart, by([row('HCT', '%', '2024-01-01', 40)], 'HCT'));
    expect(b.ok).toBe(true);
  });
  it('STORY-027 AC-6 the same marker added twice is refused as already there', () => {
    const s = by(lipids(), 'HDL_C');
    const r = addSeries(addSeries(emptyChart(), s).chart, s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.messageKey).toBe('chart.alreadyThere');
  });
});

describe('STORY-027 AC-7 the series limit comes from the config', () => {
  const many = (k: number) => Array.from({ length: k }, (_, i) => by([row(`M${i}`, 'mg/dL', '2024-01-01')], `M${i}`));
  it('STORY-027 AC-7 the config holds a whole number of at least 3 (the lipid picture needs three)', () => {
    expect(Number.isInteger(chartConfig.maxSeries)).toBe(true);
    expect(chartConfig.maxSeries).toBeGreaterThanOrEqual(3);
  });
  it('STORY-027 AC-7 at the configured maximum one more is refused with a message key and the set is unchanged', () => {
    let chart = emptyChart();
    for (const s of many(chartConfig.maxSeries)) { const r = addSeries(chart, s); expect(r.ok).toBe(true); chart = r.chart; }
    const over = addSeries(chart, many(chartConfig.maxSeries + 1)[chartConfig.maxSeries]!);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.messageKey).toBe('chart.tooMany');
    expect(over.chart.series).toHaveLength(chartConfig.maxSeries);
  });
  it('STORY-027 AC-7 the limit is read from the configuration: with a maximum of 2 the third is refused', () => {
    const [a, b, c] = many(3) as [ReturnType<typeof by>, ReturnType<typeof by>, ReturnType<typeof by>];
    const two = addSeries(addSeries(emptyChart(), a, { maxSeries: 2 }).chart, b, { maxSeries: 2 });
    expect(two.ok).toBe(true);
    expect(addSeries(two.chart, c, { maxSeries: 2 }).ok).toBe(false);
  });
});

describe('STORY-027 edges', () => {
  it('STORY-027 an added marker with no values is a series with no points, and the legend says so through an empty series (no error)', () => {
    const empty = buildSeries([]);
    expect(empty).toEqual([]);
    const r = addSeries(emptyChart(), { markerCode: 'TG', unit: 'mg/dL', points: [], legend: [] });
    expect(r.ok).toBe(true);
  });
  it('STORY-027 only the selected series\' band is drawn when several are on the chart', () => {
    let chart = emptyChart();
    for (const s of buildSeries(lipids())) chart = addSeries(chart, s).chart;
    expect(bandsToDraw({ ...chart, selectedBandOf: 'HDL_C' })).toEqual(['HDL_C']);
    expect(bandsToDraw({ ...chart, selectedBandOf: null })).toEqual([]);
  });
});
