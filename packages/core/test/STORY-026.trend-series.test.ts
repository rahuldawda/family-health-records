// STORY-026 AC-1, 2, 3, 5, 7 (S5-B6, core): the series a trend chart draws from the rows of the chart read. Plan: docs/testing/s5/S5-B6.md. No I/O.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/series.ts
//   export interface ChartRow { id: string; profile_id: string; document_id: string | null; page_no: number | null; marker_code: string | null; value_normalised: number | null; unit_normalised: string | null;
//     value_original: string | null; unit_original: string | null; ref_low: number | null; ref_high: number | null; ref_range_text: string | null; flag: string | null; taken_on: string | null;
//     verification_status: 'auto_accepted' | 'confirmed' | 'pending' | 'rejected'; source_deleted: boolean }       // exactly the columns of public.chart_values (security note 2.4)
//   export interface Point { id: string; date: string; value: number; unit: string; band: { low: number | null; high: number | null } | null; status: Status;
//     mark: { icon: string; wordKey: string; colorRole: string };      // the status mark: icon and word as well as colour (AC-2)
//     shape: string;                                                    // the point's shape: one for confirmed, a different one for unverified (AC-5)
//     verified: boolean; sourceDeleted: boolean }
//   export interface Series { markerCode: string; unit: string; points: Point[]; legend: Array<{ kind: 'confirmed' | 'unverified' | 'source_deleted'; shape: string; wordKey: string }> }
//   buildSeries(rows: ChartRow[]): Series[]     one series per marker_code; points sorted by date then id; pending and rejected rows, rows without a value, a date or a marker are left out; never throws
import { describe, expect, it } from 'vitest';
import { normaliseValue } from '../src/extraction/units.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${++n}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'TG', value_normalised: 150, unit_normalised: 'mg/dL', value_original: '150', unit_original: 'mg/dL',
  ref_low: null, ref_high: 150, ref_range_text: '< 150', flag: null, taken_on: '2020-01-01', verification_status: 'confirmed', source_deleted: false, ...o,
});
const one = (rows: ChartRow[], code = 'TG') => buildSeries(rows).find((s) => s.markerCode === code)!;

describe('STORY-026 AC-1 each point carries its own report\'s band', () => {
  const rows = [row({ taken_on: '2016-05-01', ref_low: 0, ref_high: 150, ref_range_text: '0-150' }), row({ taken_on: '2022-05-01', ref_low: 0, ref_high: 160, ref_range_text: '0-160' }), row({ taken_on: '2023-05-01', ref_low: null, ref_high: null, ref_range_text: null })];
  it('STORY-026 AC-1 printed ranges 0-150 (2016) and 0-160 (2022): the band of each point is its own, and the band drawn changes at 2022', () => {
    const p = one(rows).points;
    expect(p[0]!.band).toEqual({ low: 0, high: 150 });
    expect(p[1]!.band).toEqual({ low: 0, high: 160 });
    expect(p[0]!.band).not.toEqual(p[1]!.band);
  });
  it('STORY-026 AC-1 a point whose report printed no range has no band at all', () => {
    expect(one(rows).points[2]!.band).toBeNull();
  });
  it('STORY-026 AC-1 an upper-only range keeps low null (a "< 200" is not 0 to 200)', () => {
    expect(one([row({ ref_low: null, ref_high: 200 })]).points[0]!.band).toEqual({ low: null, high: 200 });
  });
  it('STORY-026 AC-1 points come out in date order whatever order the rows came in', () => {
    expect(one([rows[2]!, rows[0]!, rows[1]!]).points.map((x) => x.date)).toEqual(['2016-05-01', '2022-05-01', '2023-05-01']);
  });
});

describe('STORY-026 AC-2 out of range is marked by icon and word as well as colour', () => {
  const high = row({ flag: 'H', value_normalised: 212 });
  const low = row({ flag: 'L', value_normalised: 30 });
  const mid = row({ flag: null, value_normalised: 140, ref_low: 100, ref_high: 150 });
  const bare = row({ flag: null, value_normalised: 140, ref_low: null, ref_high: null, ref_range_text: null });
  const marks = () => { const p = one([high, low, mid, bare]).points; return { high: p.find((x) => x.id === high.id)!, low: p.find((x) => x.id === low.id)!, mid: p.find((x) => x.id === mid.id)!, bare: p.find((x) => x.id === bare.id)! }; };
  it('STORY-026 AC-2 a printed H is high and a printed L is low', () => {
    expect(marks().high.status).toBe('high');
    expect(marks().low.status).toBe('low');
    expect(marks().mid.status).toBe('in_range');
    expect(marks().bare.status).toBe('no_range');
  });
  it('STORY-026 AC-2 the four states have four different icons and four different word keys, and each mark names a colour role too', () => {
    const m = Object.values(marks()).map((p) => p.mark);
    expect(new Set(m.map((x) => x.icon)).size).toBe(4);
    expect(new Set(m.map((x) => x.wordKey)).size).toBe(4);
    for (const x of m) { expect(x.icon).toBeTruthy(); expect(x.wordKey).toBeTruthy(); expect(x.colorRole).toBeTruthy(); }
  });
  it('STORY-026 AC-2 the word keys are the catalogue words High, Low, In range and No range on report, and nothing like "improving" or "worse"', () => {
    const all = Object.values(marks()).map((p) => p.mark.wordKey).join(' ');
    expect(all).not.toMatch(/improv|worse|better|danger|normal for|healthy/i);
  });
});

describe('STORY-026 AC-3 several values on one day are all there', () => {
  it('STORY-026 AC-3 two values of one marker on one day, from two reports, both stay: not averaged, not dropped, in a stable order', () => {
    const a = row({ id: 'v-a', document_id: 'd-1', taken_on: '2026-03-14', value_normalised: 168 });
    const b = row({ id: 'v-b', document_id: 'd-2', taken_on: '2026-03-14', value_normalised: 171 });
    expect(one([b, a]).points.map((p) => [p.id, p.value])).toEqual([['v-a', 168], ['v-b', 171]]);
  });
  it('STORY-026 AC-3 two values of one marker on one day from the same report both stay', () => {
    const rows = [row({ id: 'v-1', taken_on: '2026-03-14', value_normalised: 100 }), row({ id: 'v-2', taken_on: '2026-03-14', value_normalised: 100 })];
    expect(one(rows).points).toHaveLength(2);
  });
});

describe('STORY-026 AC-5 values nobody has confirmed look different, by shape and in words', () => {
  const confirmed = row({ id: 'v-c', verification_status: 'confirmed', taken_on: '2020-01-01' });
  const auto = row({ id: 'v-u', verification_status: 'auto_accepted', taken_on: '2021-01-01' });
  it('STORY-026 AC-5 an auto_accepted point has a different shape from a confirmed one, and verified false', () => {
    const p = one([confirmed, auto]).points;
    expect(p[0]!.verified).toBe(true);
    expect(p[1]!.verified).toBe(false);
    expect(p[0]!.shape).not.toBe(p[1]!.shape);
  });
  it('STORY-026 AC-5 the legend has an entry for each kind of point present, with its shape and a word key, and none for kinds that are absent', () => {
    const both = one([confirmed, auto]).legend;
    expect(both.map((l) => l.kind).sort()).toEqual(['confirmed', 'unverified']);
    const p = one([confirmed, auto]).points;
    expect(both.find((l) => l.kind === 'unverified')!.shape).toBe(p[1]!.shape);
    expect(both.find((l) => l.kind === 'confirmed')!.shape).toBe(p[0]!.shape);
    for (const l of both.filter((x) => x.kind !== 'confirmed')) expect(l.wordKey, l.kind).toBeTruthy();
    expect(both.find((l) => l.kind === 'confirmed')!.wordKey ?? null, 'a confirmed point has no word key of its own (chart.confirmed is dropped)').toBeNull();
    expect(one([confirmed]).legend.map((l) => l.kind)).toEqual(['confirmed']);
  });
  it('STORY-026 AC-5 a pending or a rejected row that is passed in is not drawn (defence in depth: the read already leaves them out)', () => {
    const p = one([confirmed, row({ id: 'v-p', verification_status: 'pending' }), row({ id: 'v-r', verification_status: 'rejected' })]).points;
    expect(p.map((x) => x.id)).toEqual(['v-c']);
  });
  it('STORY-026 AC-5 a value that is both unverified and from a deleted source carries both flags and both legend entries', () => {
    const both = row({ id: 'v-b', verification_status: 'auto_accepted', source_deleted: true });
    const s = one([both]);
    expect(s.points[0]!.verified).toBe(false);
    expect(s.points[0]!.sourceDeleted).toBe(true);
    expect(s.legend.map((l) => l.kind).sort()).toEqual(['source_deleted', 'unverified']);
  });
  it('STORY-026 AC-5 a confirmed value from a deleted source is marked source deleted and is still drawn', () => {
    const p = one([row({ source_deleted: true, document_id: null, page_no: null })]).points[0]!;
    expect(p.sourceDeleted).toBe(true);
    expect(p.verified).toBe(true);
  });
});

describe('STORY-026 AC-7 values reported in different units share one axis', () => {
  it('STORY-026 AC-7 a cholesterol value reported in mmol/L and one in mg/dL are both plotted in mg/dL, the first at its converted value', () => {
    const a = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '5.2', unit: 'mmol/L' });
    const b = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '212', unit: 'mg/dL' });
    const rows = [
      row({ marker_code: 'CHOL_TOTAL', taken_on: '2016-01-01', value_original: '5.2', unit_original: 'mmol/L', value_normalised: a.value_normalised, unit_normalised: a.unit_normalised }),
      row({ marker_code: 'CHOL_TOTAL', taken_on: '2024-01-01', value_original: '212', unit_original: 'mg/dL', value_normalised: b.value_normalised, unit_normalised: b.unit_normalised }),
    ];
    const s = one(rows, 'CHOL_TOTAL');
    expect(s.unit).toBe('mg/dL');
    expect(s.points.map((p) => p.unit)).toEqual(['mg/dL', 'mg/dL']);
    expect(s.points[0]!.value).toBeCloseTo(a.value_normalised!, 6);
    expect(s.points[1]!.value).toBe(212);
  });
});

describe('STORY-026 edges', () => {
  it('STORY-026 one value only gives one point and its band; no values give no series', () => {
    expect(one([row({ ref_low: 0, ref_high: 150 })]).points).toHaveLength(1);
    expect(buildSeries([])).toEqual([]);
  });
  it('STORY-026 a row with no value, no date or no marker is left out and nothing throws', () => {
    const rows = [row({ value_normalised: null }), row({ taken_on: null }), row({ marker_code: null }), row({ id: 'v-ok' })];
    expect(() => buildSeries(rows)).not.toThrow();
    expect(one(rows).points.map((p) => p.id)).toEqual(['v-ok']);
  });
  it('STORY-026 the input rows are not changed', () => {
    const rows = [row({ taken_on: '2022-01-01' }), row({ taken_on: '2016-01-01' })];
    const copy = JSON.stringify(rows);
    buildSeries(rows);
    expect(JSON.stringify(rows)).toBe(copy);
  });
  it('STORY-026 a point carries the flags the chart needs and nothing of the report text (no raw_text, no bbox)', () => {
    const p = one([row()]).points[0]! as unknown as Record<string, unknown>;
    expect(Object.keys(p).sort()).toEqual(['band', 'date', 'id', 'mark', 'shape', 'sourceDeleted', 'status', 'unit', 'value', 'verified'].sort());
  });
});
