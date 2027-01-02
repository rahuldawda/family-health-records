// STORY-133 (docs/design/look/components.md sections 4 and 5): the three groups of Home, the short names, the range in parts, and the chart beside the list. Made-up values.
import { describe, expect, it } from 'vitest';
import { buildSeries, buildSummary, grouped, homeGroups, lookChart, rangeParts, type ChartRow } from '../src/insights/index.ts';

let n = 0;
const row = (o: Partial<ChartRow> & { marker_code: string; value: string; on: string }): ChartRow => {
  const { value, on, ...rest } = o;
  return {
    id: `r${String(++n).padStart(4, '0')}`, profile_id: 'p', document_id: `d-${on}`, page_no: 1, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
    ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null, taken_on: on, verification_status: 'confirmed', source_deleted: false, ...rest,
  };
};
const groupsOf = (rows: ChartRow[]) => homeGroups(buildSummary(rows, { keyMarkers: ['CREAT'], caps: { out: 1, latest: 1 } }));
const none = { ref_low: null, ref_high: null, ref_range_text: null };

describe('STORY-133 Home in three groups', () => {
  it('STORY-133 AC1 every result is in exactly one group, and one without a status is never under "In range"', () => {
    const g = groupsOf([
      row({ marker_code: 'GLU_FASTING', value: '118', on: '2026-12-12' }),
      row({ marker_code: 'GLU_PP', value: '60', on: '2026-12-12' }),
      row({ marker_code: 'UREA', value: '80', on: '2026-12-12' }),
      row({ marker_code: 'URIC_ACID', value: '5.1', on: '2026-12-12', ...none }),
      row({ marker_code: 'CREAT', value: '0.9', on: '2026-12-12', ...none, ref_range_text: 'see the note below' }),
    ]);
    expect(g.out.map((r) => r.card.code).sort()).toEqual(['GLU_FASTING', 'GLU_PP']);
    expect(g.inRange.map((r) => r.card.code)).toEqual(['UREA']);
    expect(g.other.map((r) => [r.card.code, r.reason]).sort()).toEqual([['CREAT', expect.stringMatching(/printed_words|unclear/)], ['URIC_ACID', 'no_range']]);
    expect([...g.out, ...g.inRange].every((r) => r.reason === null)).toBe(true);
  });

  it('STORY-133 AC2 the newest report first, by page; a result from an older report says so; nothing is ranked by how far out it is', () => {
    const g = groupsOf([
      row({ marker_code: 'TG', value: '900', on: '2026-06-14' }),
      row({ marker_code: 'GLU_FASTING', value: '101', on: '2026-12-12', page_no: 2 }),
      row({ marker_code: 'UREA', value: '400', on: '2026-12-12', page_no: 1 }),
    ]);
    expect(g.latest).toBe('2026-12-12');
    expect(g.out.map((r) => [r.card.code, r.older, r.date])).toEqual([['UREA', false, '2026-12-12'], ['GLU_FASTING', false, '2026-12-12'], ['TG', true, '2026-06-14']]);
  });

  it('STORY-133 AC3 an unverified result keeps its group; a waiting or rejected one is not there', () => {
    const g = groupsOf([
      row({ marker_code: 'LDL_C', value: '142', on: '2026-12-12', verification_status: 'auto_accepted' }),
      row({ marker_code: 'HDL_C', value: '20', on: '2026-12-12', verification_status: 'pending' }),
      row({ marker_code: 'TG', value: '20', on: '2026-12-12', verification_status: 'rejected' }),
    ]);
    expect(g.out.map((r) => [r.card.code, r.card.unverified])).toEqual([['LDL_C', true]]);
    expect([g.inRange, g.other]).toEqual([[], []]);
    expect(groupsOf([])).toEqual({ latest: null, out: [], inRange: [], other: [] });
  });

  it('STORY-133 AC4 Home has the short names of the clinical review; the full name stays on the card', () => {
    const g = groupsOf([row({ marker_code: 'GLU_PP', value: '164', on: '2026-12-12' }), row({ marker_code: 'GLU_FASTING', value: '118', on: '2026-12-12' })]);
    expect(Object.fromEntries(g.out.map((r) => [r.shortName, r.card.name]))).toEqual({ 'Glucose, after meal': 'Glucose, post-prandial (2 hours after meal)', 'Glucose, fasting': 'Glucose, fasting' });
  });

  it('STORY-133 AC5 the range in parts: between, under, up to (only when the report prints that), over, or the printed words', () => {
    const c = { low: null, high: null };
    expect(rangeParts({ ...c, low: 12, high: 15 })).toEqual({ kind: 'between', low: '12', high: '15' });
    expect(rangeParts({ ...c, high: 200, refText: '< 200' })).toEqual({ kind: 'under', high: '200' });
    for (const refText of ['Up to 200', '\u2264 200', '<= 200']) expect(rangeParts({ ...c, high: 200, refText })).toEqual({ kind: 'upTo', high: '200' });
    expect(rangeParts({ ...c, low: 40, refText: '> 40' })).toEqual({ kind: 'over', low: '40' });
    expect(rangeParts({ ...c, low: 150000, high: 410000 })).toEqual({ kind: 'between', low: '1,50,000', high: '4,10,000' });
    expect(rangeParts({ ...c, unread: { words: 'Desirable < 200', converted: false } })).toEqual({ kind: 'words', text: 'Desirable < 200' });
    expect(rangeParts(c)).toBeNull();
  });

  it.each([['999', '999'], ['6800', '6,800'], ['245000', '2,45,000'], ['12345678.50', '1,23,45,678.50'], ['-1500', '-1,500'], ['6,800', '6,800'], ['<5000', '<5000'], ['Positive', 'Positive']])('STORY-133 AC5 %s is read as %s', (from, to) => { expect(grouped(from)).toBe(to); });
});

describe('STORY-133 the chart beside the list', () => {
  const points = (rows: ChartRow[]) => buildSeries(rows)[0]!.points;
  const chart = (rows: ChartRow[]) => lookChart(points(rows), { width: 392, height: 232, text: 13 })!;
  it('STORY-133 AC6 points stand by date, above and below the limits as their values are, each with the mark of its own report', () => {
    const c = chart([row({ marker_code: 'GLU_FASTING', value: '90', on: '2024-06-18' }), row({ marker_code: 'GLU_FASTING', value: '60', on: '2024-12-18' }), row({ marker_code: 'GLU_FASTING', value: '118', on: '2026-12-12', verification_status: 'auto_accepted' })]);
    expect(c.points.map((p) => [p.kind, p.hollow, p.last])).toEqual([['circle', false, false], ['triangle-down', false, false], ['triangle-up', true, true]]);
    const [a, b, z] = c.points as [typeof c.points[0], typeof c.points[0], typeof c.points[0]];
    expect((b.x - a.x) / (z.x - a.x)).toBeCloseTo(183 / 907, 1);
    const [high, low] = c.limits as [typeof c.limits[0], typeof c.limits[0]];
    expect([high.label, low.label]).toEqual(['100', '70']);
    expect(z.y).toBeLessThan(high.y); expect(a.y).toBeGreaterThan(high.y); expect(a.y).toBeLessThan(low.y); expect(b.y).toBeGreaterThan(low.y);
    expect(c.years.map((y) => y.year)).toEqual(['2024', '2025', '2026']);
    for (const p of c.points) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThan(high.x2); }
  });
  it('STORY-133 AC6 another range in an older report: the grey part changes at the date of the report that has the new one', () => {
    const c = chart([row({ marker_code: 'GLU_FASTING', value: '90', on: '2024-06-18', ref_high: 110, ref_range_text: '70 - 110' }), row({ marker_code: 'GLU_FASTING', value: '95', on: '2026-12-12' })]);
    expect(c.bands).toHaveLength(2);
    expect(c.bands[1]!.x).toBe(c.points[1]!.x);
    expect(c.bands[0]!.top).toBeLessThan(c.bands[1]!.top);
    expect(c.limits.filter((l) => l.label === '110')).toEqual([]);
  });
  it('STORY-133 AC6 one result, one limit, no range at all, and nothing to draw', () => {
    const one = chart([row({ marker_code: 'HDL_C', value: '48', on: '2026-12-12', ref_low: 40, ref_high: null, ref_range_text: '> 40' })]);
    expect([one.line, one.points.length, one.limits.length, one.bands[0]!.top]).toEqual(['', 1, 1, 0]);
    const bare = chart([row({ marker_code: 'HDL_C', value: '48', on: '2026-12-12', ...none })]);
    expect([bare.bands, bare.limits, bare.points[0]!.kind]).toEqual([[], [], 'diamond']);
    expect(lookChart([], { width: 392, height: 232, text: 13 })).toBeNull();
  });
});
