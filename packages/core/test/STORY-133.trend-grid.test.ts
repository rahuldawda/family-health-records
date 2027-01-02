// STORY-133 (docs/design/look/components.md section 9): every test at once, as Trends shows it on a laptop. Made-up values.
import { describe, expect, it } from 'vitest';
import { buildSeries, lookChart, trendGrid, type ChartRow } from '../src/insights/index.ts';

let n = 0;
const row = (marker_code: string, value: string, on: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id: `r${String(++n).padStart(4, '0')}`, profile_id: 'p', document_id: 'd', page_no: 1, marker_code, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null, taken_on: on, verification_status: 'confirmed', source_deleted: false, ...o,
});
describe('STORY-133 every test at once', () => {
  const grid = trendGrid(buildSeries([row('TG', '90', '2024-06-18'), row('TG', '140', '2026-12-12'), row('CHOL_TOTAL', '90', '2026-12-12'), row('CREAT', '80', '2026-06-14'), row('HGB', '80', '2026-12-12')]))!;
  it('STORY-133 AC16 groups in the order of a paper, tests in the dictionary\'s; each test once, with its newest result', () => {
    expect(grid.groups.map((g) => [g.key, g.cells.map((c) => [c.code, c.latestText, c.status, c.count])])).toEqual([['bloodCount', [['HGB', '80', 'in_range', 1]]], ['cholesterol', [['CHOL_TOTAL', '90', 'in_range', 1], ['TG', '140', 'high', 2]]], ['kidney', [['CREAT', '80', 'in_range', 1]]]]);
  });
  it('STORY-133 AC16 a test that is not in the newest report says so, and all small lines span the same days', () => {
    expect(grid.groups.flatMap((g) => g.cells).filter((c) => c.older).map((c) => c.code)).toEqual(['CREAT']);
    expect([grid.from, grid.to]).toEqual(['2024-06-18', '2026-12-12']);
    const of = (code: string) => lookChart(grid.groups.flatMap((g) => g.cells).find((c) => c.code === code)!.series.points, { width: 187, height: 28, text: 13, small: grid })!;
    expect(of('TG').points.map((p) => p.x)).toEqual([7, 180]);
    expect(of('CREAT').points[0]!.x).toBeLessThan(180);
    expect([of('TG').years, of('TG').bands[0]!.width]).toEqual([[], 187]);
  });
  it('STORY-133 AC16 a group whose tests have a chart together names it; one test alone has none', () => {
    expect(grid.groups.map((g) => g.preset)).toEqual([null, 'cholesterol', null]);
    expect(trendGrid([])).toBeNull();
  });
});
