// STORY-074 / STORY-026 AC-2 (S5-B6, clinical review lows): extra flag words, strict printed comparators, band rounding and the one-unit guard. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';
import { seriesStyle, chartConfig } from '../src/insights/chart.ts';
import { statusOf } from '../src/insights/status.ts';

const s = (flag: string | null, value: number | null, refLow: number | null, refHigh: number | null, refText: string | null = null) => statusOf({ flag, value, refLow, refHigh, refText });
const row = (o: Partial<ChartRow>): ChartRow => ({
  id: 'v-1', profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'CHOL_TOTAL', value_normalised: 150, unit_normalised: 'mg/dL', value_original: '150', unit_original: 'mg/dL',
  ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: '2024-01-01', verification_status: 'confirmed', source_deleted: false, ...o,
});

describe('STORY-074 flag words', () => {
  it('STORY-074 HH is high, LL is low, and N lets the printed range decide (no log code)', () => {
    const codes: string[] = [];
    expect(statusOf({ flag: 'HH', value: 1, refLow: null, refHigh: null }, (c) => codes.push(c))).toBe('high');
    expect(statusOf({ flag: 'll', value: 1, refLow: null, refHigh: null }, (c) => codes.push(c))).toBe('low');
    expect(statusOf({ flag: 'N', value: 250, refLow: null, refHigh: 200 }, (c) => codes.push(c))).toBe('high');
    expect(statusOf({ flag: 'N', value: 150, refLow: null, refHigh: 200 }, (c) => codes.push(c))).toBe('in_range');
    expect(codes).toEqual([]);
  });
});

describe('STORY-026 strict printed comparators are exclusive', () => {
  it('STORY-026 200 against "< 200" is high and 40 against "> 40" is low', () => {
    expect(s(null, 200, null, 200, '< 200')).toBe('high');
    expect(s(null, 199, null, 200, '< 200')).toBe('in_range');
    expect(s(null, 40, 40, null, '> 40')).toBe('low');
    expect(s(null, 41, 40, null, '> 40')).toBe('in_range');
  });
  it('STORY-026 "<= 200" and a two-sided "13 - 17" stay inclusive, and no text means inclusive', () => {
    expect(s(null, 200, null, 200, '<= 200')).toBe('in_range');
    expect(s(null, 17, 13, 17, '13 - 17')).toBe('in_range');
    expect(s(null, 200, null, 200)).toBe('in_range');
  });
  it('STORY-026 the series passes the printed text through', () => {
    expect(buildSeries([row({ value_original: '200', value_normalised: 200 })])[0]!.points[0]!.status).toBe('high');
  });
});

describe('STORY-094 a converted HbA1c band uses display_decimals', () => {
  it('STORY-094 a band printed in mmol/mol shows one decimal in %', () => {
    const p = buildSeries([row({ marker_code: 'HBA1C', unit_original: 'mmol/mol', unit_normalised: '%', value_original: '48', value_normalised: 6.5, ref_high: 42, ref_range_text: null })])[0]!.points[0]!;
    expect(p.band!.high).toBe(6); // 42 mmol/mol is 5.99 %, one decimal gives 6.0 (a significant-figure rule would give 5.99)
  });
});

describe('STORY-026 one unit per series', () => {
  it('STORY-026 a point in another unit is dropped, never plotted on the same axis', () => {
    const s1 = buildSeries([row({ id: 'a', taken_on: '2020-01-01' }), row({ id: 'b', taken_on: '2021-01-01', unit_normalised: 'mmol/L' })]);
    expect(s1[0]!.points.map((p) => p.id)).toEqual(['a']);
    expect(new Set(s1[0]!.points.map((p) => p.unit)).size).toBe(1);
  });
});

describe('STORY-027 series are told apart by colour and line pattern, never by marker shape', () => {
  it('STORY-027 AC-5 a series style has a pattern and a chart colour role and no marker shape; the eight colours differ', () => {
    const st = Array.from({ length: chartConfig.maxSeries }, (_, i) => seriesStyle(i));
    for (const x of st) expect(Object.keys(x).sort()).toEqual(['colorRole', 'pattern']);
    expect(new Set(st.map((x) => x.colorRole)).size).toBe(chartConfig.maxSeries);
    expect(st[0]!.colorRole).toBe('chartSeries1');
    expect(new Set(st.slice(0, 4).map((x) => x.pattern)).size).toBe(4);
  });
  it('STORY-027 two series with the same statuses draw the same shapes', () => {
    const a = buildSeries([row({ marker_code: 'M1', flag: 'H' }), row({ id: 'v-2', marker_code: 'M2', flag: 'H' })]);
    expect(a[0]!.points[0]!.shape).toBe(a[1]!.points[0]!.shape);
    expect(a[0]!.points[0]!.mark).toEqual(a[1]!.points[0]!.mark);
  });
});
