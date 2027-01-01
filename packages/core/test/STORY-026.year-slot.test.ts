// STORY-026 AC-8 (design review of PR #105, findings 6 and 7): chart text follows the person's text size, and no year label is cut at the edge of a scrolling chart.
import { describe, expect, it } from 'vitest';
import { buildSeries, fitYearSlot, layoutChart, type ChartRow } from '../src/index.ts';

const row = (taken_on: string): ChartRow => ({
  id: taken_on, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 120, unit_normalised: 'mg/dL', value_original: '120', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on, verification_status: 'confirmed', source_deleted: false,
});
const series = buildSeries([row('2014-06-15'), row('2026-06-15')]);

describe('STORY-026 the year slot', () => {
  it('STORY-026 when the years fit they share the view', () => {
    expect(fitYearSlot(1000, 13, 24, 16)).toBe(Math.floor((1000 - 48) / 13));
  });
  it('STORY-026 when the chart scrolls, the left edge at the latest results falls between two years', () => {
    for (const view of [204, 270, 300, 543]) {
      for (const textPx of [16, 20, 32]) {
        const slot = fitYearSlot(view, 13, 24, textPx);
        const full = 13 * slot + 2 * 24;
        const years = (full - view - 24) / slot; // how many whole years are left of the view
        expect(Math.abs(years - Math.round(years)), `view ${view}, text ${textPx}`).toBeLessThan(1e-9);
        expect(slot).toBeGreaterThanOrEqual(56);
        expect(slot, 'a year label fits its slot').toBeGreaterThanOrEqual(textPx * 2.4 + 8);
      }
    }
  });
});

describe('STORY-026 chart text at a larger text size', () => {
  it('STORY-026 the axis and the room under the plot grow with the text; at the default size nothing changes', () => {
    const o = { width: 600, height: 400, pxPerYear: 56, scale: 'standard' as const };
    const normal = layoutChart(series, o);
    expect(layoutChart(series, { ...o, textScale: 1 }).plot).toEqual(normal.plot);
    const big = layoutChart(series, { ...o, textScale: 2 });
    expect(big.plot.bottom).toBe(400 - (2 * 12 + 16)); // the words of a Standard chart are 12 (STORY-129)
    expect(big.axis.width).toBeGreaterThan(normal.axis.width);
  });
});
