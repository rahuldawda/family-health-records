// STORY-026 AC-4, AC-6 and STORY-027 AC-2 (S5-B7, core): the pure geometry of a trend chart. Plan: docs/testing/s5/S5-B7.md (TC-1, TC-2, TC-4, TC-8). No I/O, no DOM, no clock.
// ADR-011 decision 1: our own SVG draws the chart, and every number it draws comes from this module, so the web and Android charts cannot disagree.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/chart-geometry.ts, exported from packages/core/src/insights/index.ts
//   type Scale = 'standard' | 'calm' | 'doctor'
//   layoutChart(series: Series[], o: { width: number; height: number; pxPerYear: number; scale: Scale }) -> Layout, where
//     Layout = { years: number[]; scrollWidth: number; dayX(date: string): number;
//       points: Array<{ id: string; markerCode: string; date: string; x: number; y: number; kind: 'circle' | 'triangle-up' | 'triangle-down' | 'diamond'; hollow: boolean; badge: boolean;
//                       offset: number; hit: { x: number; y: number; w: number; h: number } }>;
//       stacks: Array<{ markerCode: string; date: string; ids: string[]; hit: { x: number; y: number; w: number; h: number } }> }
//     years: every calendar year from the earliest to the latest point (all series), ascending. scrollWidth = years.length * pxPerYear exactly (margins are outside this number).
//     x: linear in calendar days over [1 January of the first year, 1 January after the last year] mapped to [0, scrollWidth]; a point's x = dayX(date) + offset.
//     y: linear in value over all series of the chart (one scale), a larger value has a smaller y (higher on the screen), always inside [0, height]; padding is the developer's choice.
//     kind: the point's own status only (high 'triangle-up', low 'triangle-down', in_range 'circle', no_range 'diamond'); never from the series. hollow = not verified; badge = sourceDeleted.
//     same-day: points of one series on one date are spread along x so adjacent centres are exactly 8 apart, centred on dayX(date); `offset` is that shift (0 for a single point); `stacks` lists
//       each series' dates with two or more points (the stack button of STORY-026 AC-4), in date order, ids in the points' order, `hit` covering all of them.
//     hit: a box centred on the point, 48 by 48 at 'standard', 56 by 56 at 'calm' and at 'doctor' (the design's touch targets).
//   bandSteps(series: Series) -> Array<{ fromDate: string; low: number | null; high: number | null }>: the band of the series over time; a new step starts only where the band changes
//     (equal consecutive bands merge); a point with no band gives { low: null, high: null }. (contract: "Range on report changed on <date>")
//   rowsOfPerson(rows: ChartRow[], personId: string) -> { rows: ChartRow[]; dropped: number }: keeps only rows whose profile_id is the person's and counts the others (security 2.2).
//   latestScrollOffset(scrollWidth: number, viewportWidth: number) -> number: max(0, scrollWidth - viewportWidth): the chart opens at the latest results. scrolls(scrollWidth, viewportWidth) -> boolean.
import { describe, expect, it } from 'vitest';
import { bandSteps, latestScrollOffset, layoutChart, rowsOfPerson, scrolls } from '../src/insights/chart-geometry.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${String(++n).padStart(3, '0')}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 90, unit_normalised: 'mg/dL', value_original: '90', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2020-06-15', verification_status: 'confirmed', source_deleted: false, ...o,
});
const O = { width: 700, height: 300, pxPerYear: 56, scale: 'standard' as const };
const DAY = 86_400_000;
const days = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;

/** one value per year 2014 to 2026 on 15 June, values rising 100 to 220 */
const yearly = () => Array.from({ length: 13 }, (_, i) => row({ taken_on: `${2014 + i}-06-15`, value_normalised: 100 + 10 * i, value_original: String(100 + 10 * i) }));

describe('STORY-027 AC-2 the x axis labels every year and places points by date', () => {
  it('STORY-027 AC-2 2014 to 2026: every year is labelled, once, ascending', () => {
    const l = layoutChart(buildSeries(yearly()), O);
    expect(l.years).toEqual([2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  });
  it('STORY-027 AC-2 a gap of years is not skipped: two points in 2014 and 2026 label all thirteen years', () => {
    const l = layoutChart(buildSeries([row({ taken_on: '2014-02-01' }), row({ taken_on: '2026-11-30' })]), O);
    expect(l.years).toHaveLength(13);
    expect(l.years[0]).toBe(2014);
    expect(l.years.at(-1)).toBe(2026);
  });
  it('STORY-027 AC-2 the years come from every series on the chart, not from the first one', () => {
    const l = layoutChart(buildSeries([row({ marker_code: 'HDL_C', taken_on: '2016-03-01' }), row({ marker_code: 'LDL_C', taken_on: '2012-01-05' }), row({ marker_code: 'CHOL_TOTAL', taken_on: '2020-07-07' })]), O);
    expect(l.years).toEqual([2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020]);
  });
  it('STORY-027 AC-2 the scroll width is exactly pxPerYear for each year', () => {
    const l = layoutChart(buildSeries(yearly()), O);
    expect(l.scrollWidth).toBe(13 * 56);
    expect(layoutChart(buildSeries(yearly()), { ...O, pxPerYear: 80 }).scrollWidth).toBe(13 * 80);
  });
  it('STORY-027 AC-2 positions are by date: uneven gaps stay uneven (x differences are proportional to day differences)', () => {
    const dates = ['2014-03-01', '2014-04-01', '2017-09-20', '2018-01-02', '2026-12-01'];
    const l = layoutChart(buildSeries(dates.map((d) => row({ taken_on: d }))), O);
    const xs = dates.map((d) => l.points.find((p) => p.date === d)!.x);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]).toBeGreaterThan(xs[i - 1]!);
      const ratio = (xs[i]! - xs[i - 1]!) / (days(dates[i]!) - days(dates[i - 1]!));
      const first = (xs[1]! - xs[0]!) / (days(dates[1]!) - days(dates[0]!));
      expect(ratio / first, `px per day between ${dates[i - 1]} and ${dates[i]}`).toBeCloseTo(1, 6);
    }
    for (const x of xs) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(l.scrollWidth); }
  });
  it('STORY-027 AC-2 a point on 1 January of a year sits in that year\'s column, not the previous one (dayX is by calendar date, no time zone)', () => {
    const l = layoutChart(buildSeries([row({ taken_on: '2014-01-01' }), row({ taken_on: '2015-01-01' }), row({ taken_on: '2020-12-31' })]), O);
    expect(l.dayX('2014-01-01')).toBe(0);
    expect(l.dayX('2015-01-01')).toBeGreaterThan(0.99 * 56);
    expect(l.dayX('2015-01-01')).toBeLessThan(1.01 * 56);
    expect(l.dayX('2020-12-31')).toBeLessThan(l.scrollWidth);
  });
  it('STORY-027 AC-2 the same values give the same layout (pure, no clock, inputs unchanged)', () => {
    const series = buildSeries(yearly());
    const before = JSON.stringify(series);
    const a = layoutChart(series, O); const b = layoutChart(series, O);
    expect(JSON.stringify(a.points)).toBe(JSON.stringify(b.points));
    expect(JSON.stringify(series)).toBe(before);
  });
  it('STORY-027 AC-2 no points: no years, no width, no points, no stacks, and nothing throws', () => {
    const l = layoutChart([], O);
    expect(l.years).toEqual([]); expect(l.scrollWidth).toBe(0); expect(l.points).toEqual([]); expect(l.stacks).toEqual([]);
  });
});

describe('STORY-026 the vertical axis', () => {
  const l = layoutChart(buildSeries([100, 150, 200, 250].map((v, i) => row({ taken_on: `${2020 + i}-05-05`, value_normalised: v, value_original: String(v) }))), O);
  const ys = [...l.points].sort((a, b) => a.date.localeCompare(b.date)).map((p) => p.y);
  it('STORY-026 a larger value is higher on the screen (a smaller y) and equal steps give equal distances', () => {
    expect(ys[0]).toBeGreaterThan(ys[1]!); expect(ys[1]).toBeGreaterThan(ys[2]!); expect(ys[2]).toBeGreaterThan(ys[3]!);
    expect(ys[0]! - ys[1]!).toBeCloseTo(ys[1]! - ys[2]!, 6);
    expect(ys[1]! - ys[2]!).toBeCloseTo(ys[2]! - ys[3]!, 6);
  });
  it('STORY-026 every point is inside the plot height', () => {
    for (const p of l.points) { expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(O.height); }
  });
  it('STORY-026 one value alone is drawn inside the plot (no division by zero, no NaN)', () => {
    const one = layoutChart(buildSeries([row()]), O).points[0]!;
    expect(Number.isFinite(one.x)).toBe(true); expect(Number.isFinite(one.y)).toBe(true);
    expect(one.y).toBeGreaterThanOrEqual(0); expect(one.y).toBeLessThanOrEqual(O.height);
  });
  it('STORY-027 AC-2 two series on one chart share one vertical scale: the same number has the same y', () => {
    const two = layoutChart(buildSeries([row({ marker_code: 'LDL_C', value_normalised: 120, taken_on: '2020-01-10' }), row({ marker_code: 'HDL_C', value_normalised: 120, taken_on: '2021-01-10' }), row({ marker_code: 'CHOL_TOTAL', value_normalised: 240, taken_on: '2022-01-10' })]), O);
    const y = (code: string) => two.points.find((p) => p.markerCode === code)!.y;
    expect(y('LDL_C')).toBeCloseTo(y('HDL_C'), 6);
    expect(y('CHOL_TOTAL')).toBeLessThan(y('LDL_C'));
  });
});

describe('STORY-026 AC-6 the shape of a point is its own status, solid or hollow, with a badge for a deleted source', () => {
  const rows = [
    row({ id: 'r-high', value_normalised: 150, value_original: '150', flag: 'H', taken_on: '2021-01-01' }),
    row({ id: 'r-low', marker_code: 'HDL_C', value_normalised: 30, value_original: '30', ref_low: 40, ref_high: null, ref_range_text: '> 40', flag: 'L', taken_on: '2021-02-01' }),
    row({ id: 'r-in', value_normalised: 80, value_original: '80', taken_on: '2021-03-01' }),
    row({ id: 'r-none', value_normalised: 80, value_original: '80', ref_high: null, ref_range_text: null, taken_on: '2021-04-01' }),
    row({ id: 'r-unv', value_normalised: 85, value_original: '85', verification_status: 'auto_accepted', taken_on: '2021-05-01' }),
    row({ id: 'r-del', value_normalised: 86, value_original: '86', source_deleted: true, document_id: null, taken_on: '2021-06-01' }),
    row({ id: 'r-both', value_normalised: 87, value_original: '87', source_deleted: true, document_id: null, verification_status: 'auto_accepted', taken_on: '2021-07-01' }),
  ];
  const l = layoutChart(buildSeries(rows), O);
  const p = (id: string) => l.points.find((x) => x.id === id)!;
  it('STORY-026 AC-6 high is a triangle up, low a triangle down, in range a circle, no range a diamond', () => {
    expect(p('r-high').kind).toBe('triangle-up');
    expect(p('r-low').kind).toBe('triangle-down');
    expect(p('r-in').kind).toBe('circle');
    expect(p('r-none').kind).toBe('diamond');
  });
  it('STORY-026 AC-6 confirmed is solid, unverified is hollow, whatever the status', () => {
    expect(p('r-in').hollow).toBe(false);
    expect(p('r-high').hollow).toBe(false);
    expect(p('r-unv').hollow).toBe(true);
    expect(p('r-both').hollow).toBe(true);
  });
  it('STORY-084 AC1 a deleted source has the badge; one that is also unverified has the badge and is hollow (AC5); others have no badge', () => {
    expect(p('r-del').badge).toBe(true); expect(p('r-del').hollow).toBe(false);
    expect(p('r-both').badge).toBe(true); expect(p('r-both').hollow).toBe(true);
    for (const id of ['r-high', 'r-low', 'r-in', 'r-none', 'r-unv']) expect(p(id).badge, id).toBe(false);
  });
  it('STORY-027 AC-5 the shape never comes from the series: two series with the same statuses have the same shapes', () => {
    const a = layoutChart(buildSeries([row({ marker_code: 'LDL_C', value_normalised: 80, taken_on: '2021-01-01' }), row({ marker_code: 'HDL_C', value_normalised: 80, taken_on: '2021-02-01' })]), O);
    expect(new Set(a.points.map((x) => x.kind))).toEqual(new Set(['circle']));
  });
});

describe('STORY-026 AC-4 two values on one day', () => {
  const rows = [row({ id: 'a-1', taken_on: '2026-03-14', value_normalised: 108, value_original: '108' }), row({ id: 'a-2', taken_on: '2026-03-14', value_normalised: 112, value_original: '112', document_id: 'd-2' }),
    row({ id: 'a-0', taken_on: '2025-03-14', value_normalised: 98, value_original: '98' }), row({ id: 'a-3', taken_on: '2024-03-14', value_normalised: 99, value_original: '99' })];
  const l = layoutChart(buildSeries(rows), O);
  const p = (id: string) => l.points.find((x) => x.id === id)!;
  it('STORY-026 AC-4 both same-day points are present and exactly 8 apart, centred on the date', () => {
    expect(Math.abs(p('a-2').x - p('a-1').x)).toBeCloseTo(8, 6);
    expect((p('a-1').x + p('a-2').x) / 2).toBeCloseTo(l.dayX('2026-03-14'), 6);
    expect(p('a-1').offset).toBeCloseTo(p('a-1').x - l.dayX('2026-03-14'), 6);
    expect(p('a-2').offset).toBeCloseTo(p('a-2').x - l.dayX('2026-03-14'), 6);
  });
  it('STORY-026 AC-4 a single point has offset 0', () => {
    expect(p('a-0').offset).toBe(0); expect(p('a-3').offset).toBe(0);
    expect(p('a-0').x).toBeCloseTo(l.dayX('2025-03-14'), 6);
  });
  it('STORY-026 AC-4 one stack, for that day only, lists both ids; its hit area covers both points', () => {
    expect(l.stacks).toHaveLength(1);
    const s = l.stacks[0]!;
    expect(s.date).toBe('2026-03-14');
    expect([...s.ids].sort()).toEqual(['a-1', 'a-2']);
    for (const id of ['a-1', 'a-2']) {
      expect(s.hit.x).toBeLessThanOrEqual(p(id).x);
      expect(s.hit.x + s.hit.w).toBeGreaterThanOrEqual(p(id).x);
      expect(s.hit.y).toBeLessThanOrEqual(p(id).y);
      expect(s.hit.y + s.hit.h).toBeGreaterThanOrEqual(p(id).y);
    }
    expect(s.hit.w).toBeGreaterThanOrEqual(48); expect(s.hit.h).toBeGreaterThanOrEqual(48);
  });
  it('STORY-026 AC-4 three on a day: centres 8 apart, still centred, one stack of three', () => {
    const three = layoutChart(buildSeries([1, 2, 3].map((i) => row({ id: `t-${i}`, taken_on: '2022-02-02', value_normalised: 90 + i }))), O);
    const xs = ['t-1', 't-2', 't-3'].map((id) => three.points.find((q) => q.id === id)!.x).sort((a, b) => a - b);
    expect(xs[1]! - xs[0]!).toBeCloseTo(8, 6); expect(xs[2]! - xs[1]!).toBeCloseTo(8, 6);
    expect(xs[1]!).toBeCloseTo(three.dayX('2022-02-02'), 6);
    expect(three.stacks).toHaveLength(1); expect(three.stacks[0]!.ids).toHaveLength(3);
  });
  it('STORY-026 AC-4 two series with a value on the same day are not a stack (a stack is one series, one day)', () => {
    const l2 = layoutChart(buildSeries([row({ marker_code: 'LDL_C', taken_on: '2022-02-02' }), row({ marker_code: 'HDL_C', taken_on: '2022-02-02' })]), O);
    expect(l2.stacks).toEqual([]);
    expect(l2.points.every((q) => q.offset === 0)).toBe(true);
  });
});

describe('STORY-026 touch targets', () => {
  const series = buildSeries(yearly());
  it.each([['standard', 48], ['calm', 56], ['doctor', 56]] as const)('STORY-026 at %s a point has a %s px box centred on it', (scale, size) => {
    const l = layoutChart(series, { ...O, scale });
    for (const q of l.points) {
      expect(q.hit.w).toBe(size); expect(q.hit.h).toBe(size);
      expect(q.hit.x + q.hit.w / 2).toBeCloseTo(q.x, 6);
      expect(q.hit.y + q.hit.h / 2).toBeCloseTo(q.y, 6);
    }
  });
  it('STORY-026 boxes of points on different dates a year apart do not overlap (56 px a year against 48 px boxes)', () => {
    const l = layoutChart(series, O);
    const sorted = [...l.points].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]!.hit.x, `${sorted[i]!.date}`).toBeGreaterThanOrEqual(sorted[i - 1]!.hit.x + sorted[i - 1]!.hit.w);
  });
});

describe('STORY-026 AC-1 and AC-6 the band over time', () => {
  const rows = [
    row({ taken_on: '2014-06-15', ref_high: 100 }), row({ taken_on: '2016-06-15', ref_high: 100 }), row({ taken_on: '2020-06-15', ref_high: 130 }), row({ taken_on: '2022-06-15', ref_high: 130 }),
    row({ taken_on: '2023-06-15', ref_high: 100 }), row({ taken_on: '2025-06-15', ref_high: null, ref_range_text: null }),
  ];
  const steps = bandSteps(buildSeries(rows)[0]!);
  it('STORY-026 AC-1 a new step starts only where the band changes: 2014, 2020, 2023, and the point with no range', () => {
    expect(steps).toEqual([
      { fromDate: '2014-06-15', low: null, high: 100 },
      { fromDate: '2020-06-15', low: null, high: 130 },
      { fromDate: '2023-06-15', low: null, high: 100 },
      { fromDate: '2025-06-15', low: null, high: null },
    ]);
  });
  it('STORY-026 AC-1 a series whose band never changes has exactly one step', () => {
    expect(bandSteps(buildSeries([row({ taken_on: '2018-01-01' }), row({ taken_on: '2019-01-01' })])[0]!)).toHaveLength(1);
  });
  it('STORY-026 AC-1 a series with no range at all has one step with no bounds (no band is drawn)', () => {
    expect(bandSteps(buildSeries([row({ ref_high: null, ref_range_text: null })])[0]!)).toEqual([{ fromDate: '2020-06-15', low: null, high: null }]);
  });
});

describe('STORY-026 one person per chart (security note 2.2)', () => {
  it('STORY-026 a row of another profile is dropped and counted, never drawn', () => {
    const mine = [row({ id: 'm-1' }), row({ id: 'm-2', taken_on: '2021-06-15' })];
    const foreign = [row({ id: 'f-1', profile_id: 'p-2' }), row({ id: 'f-2', profile_id: 'p-3', taken_on: '2022-06-15' })];
    const r = rowsOfPerson([...mine, ...foreign], 'p-1');
    expect(r.rows.map((x) => x.id)).toEqual(['m-1', 'm-2']);
    expect(r.dropped).toBe(2);
    const l = layoutChart(buildSeries(r.rows), O);
    expect(l.points.map((q) => q.id).sort()).toEqual(['m-1', 'm-2']);
  });
  it('STORY-026 when every row is the person\'s nothing is dropped', () => {
    expect(rowsOfPerson([row(), row()], 'p-1').dropped).toBe(0);
  });
  it('STORY-026 when no row is the person\'s the chart is empty, not an error', () => {
    const r = rowsOfPerson([row({ profile_id: 'p-9' })], 'p-1');
    expect(r.rows).toEqual([]); expect(r.dropped).toBe(1);
  });
});

describe('STORY-026 the chart opens at the latest results', () => {
  it('STORY-026 a chart wider than its viewport opens scrolled to the end and is a scroll region; one that fits starts at 0 and is not', () => {
    expect(latestScrollOffset(13 * 56, 320)).toBe(13 * 56 - 320);
    expect(scrolls(13 * 56, 320)).toBe(true);
    expect(latestScrollOffset(13 * 56, 1000)).toBe(0);
    expect(scrolls(13 * 56, 1000)).toBe(false);
    expect(scrolls(500, 500)).toBe(false);
  });
});
