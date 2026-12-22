// STORY-026 AC-6 and STORY-027 AC-2 on the synthetic fixtures (S5-B7, golden): the values the fixtures expect, turned into chart rows, give the series and the geometry the design needs.
// Plan: docs/testing/s5/S5-B7.md (fixtures). fx25 (2014, mg/dL), fx23 (2026-03-14, mg/dL), fx26 (2026-06-20, mmol/L) are the same synthetic person's lipid history; fx04 has mixed units; fx13 has flags.
// No parser, no PDF: the `expected.json` of each fixture is the truth (the extraction's own accuracy is STORY-012). Needs `fixtures/reports` only.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { layoutChart } from '../../src/insights/chart-geometry.ts';
import { buildSeries, type ChartRow } from '../../src/insights/series.ts';
import { normaliseValue } from '../../src/extraction/units.ts';

interface Expected { document: { date: string }; values: Array<{ marker_code: string; value_text: string; value: number | null; unit: string; ref_range_text: string | null; ref_low: number | null; ref_high: number | null; flag: string | null }> }
const dir = fileURLToPath(new URL('../../../../fixtures/reports', import.meta.url));
const load = (id: string): Expected => JSON.parse(readFileSync(`${dir}/${id}/expected.json`, 'utf8')) as Expected;
let n = 0;
/** what the extraction would have stored for each expected value: the dictionary's normalisation and the printed range as printed, confirmed */
const rowsOf = (id: string): ChartRow[] => load(id).values.filter((v) => v.value !== null).flatMap((v) => {
  const norm = normaliseValue({ markerCode: v.marker_code, value: v.value_text, unit: v.unit });
  if (norm.reason !== 'ok' || norm.value_normalised === null) return [];
  return [{
    id: `${id.slice(0, 4)}-${++n}`, profile_id: 'p-fx', document_id: id, page_no: 1, marker_code: v.marker_code, value_normalised: norm.value_normalised, unit_normalised: norm.unit_normalised,
    value_original: v.value_text, unit_original: v.unit, ref_low: v.ref_low, ref_high: v.ref_high, ref_range_text: v.ref_range_text, flag: v.flag, taken_on: load(id).document.date.slice(0, 10),
    verification_status: 'confirmed' as const, source_deleted: false,
  }];
});
const O = { width: 700, height: 300, pxPerYear: 56, scale: 'standard' as const };
const lipids = [...rowsOf('fx25-trend-2014-lipid-digital'), ...rowsOf('fx23-same-day-lipid-digital'), ...rowsOf('fx26-trend-2026-lipid-mmol-digital')];

describe('STORY-027 AC-2 the lipid history of the fixtures, 2014 to 2026', () => {
  const series = buildSeries(lipids);
  const layout = layoutChart(series.filter((s) => ['CHOL_TOTAL', 'HDL_C', 'LDL_C'].includes(s.markerCode)), O);
  it('STORY-027 AC-2 total cholesterol, HDL and LDL are three separate series of three points each (2014, 2026-03, 2026-06)', () => {
    for (const code of ['CHOL_TOTAL', 'HDL_C', 'LDL_C']) {
      const s = series.find((x) => x.markerCode === code)!;
      expect(s, code).toBeDefined();
      expect(s.points.map((p) => p.date)).toEqual(['2014-06-17', '2026-03-14', '2026-06-20']);
      expect(s.unit, 'one axis: the mmol/L report is on the mg/dL axis').toBe('mg/dL');
    }
  });
  it('STORY-027 AC-2 every year from 2014 to 2026 is labelled although only two years hold reports', () => {
    expect(layout.years).toEqual(Array.from({ length: 13 }, (_, i) => 2014 + i));
    expect(layout.scrollWidth).toBe(13 * 56);
  });
  it('STORY-026 AC-6 the points are placed by date: the two 2026 reports are close and far from 2014', () => {
    const x = (code: string, date: string) => layout.points.find((p) => p.markerCode === code && p.date === date)!.x;
    expect(x('LDL_C', '2026-06-20') - x('LDL_C', '2026-03-14')).toBeLessThan(56);
    expect(x('LDL_C', '2026-03-14') - x('LDL_C', '2014-06-17')).toBeGreaterThan(11 * 56);
  });
  it('STORY-026 AC-6 the shapes follow the status: LDL is high on all three reports (3.4 against a printed "< 3.4" is high, S5-B6), HDL 1.2 mmol/L against "> 1.0" is a circle, HDL 38 against "> 40" a triangle down', () => {
    const k = (code: string, date: string) => layout.points.find((p) => p.markerCode === code && p.date === date)!.kind;
    for (const d of ['2014-06-17', '2026-03-14', '2026-06-20']) expect(k('LDL_C', d), `LDL ${d}`).toBe('triangle-up');
    expect(k('HDL_C', '2026-06-20')).toBe('circle');
    expect(k('HDL_C', '2014-06-17')).toBe('triangle-down');
  });
  it('STORY-026 AC-1 each point carries its own report\'s band: LDL under 100 on the two mg/dL reports and the converted band on the mmol/L one', () => {
    const ldl = series.find((s) => s.markerCode === 'LDL_C')!;
    expect(ldl.points[0]!.band).toEqual({ low: null, high: 100 });
    expect(ldl.points[2]!.band?.high, 'converted from the printed 3.4 mmol/L').toBeGreaterThan(125);
    expect(ldl.points[2]!.band?.high).toBeLessThan(135);
  });
});

describe('STORY-026 AC-4 the same-day reports (fx23 and fx24, 14 March 2026)', () => {
  it('STORY-026 AC-4 two reports of one day give one point each per marker, and a marker in both would be a stack', () => {
    const rows = [...rowsOf('fx23-same-day-lipid-digital'), ...rowsOf('fx23-same-day-lipid-digital').map((r) => ({ ...r, id: `${r.id}-b`, document_id: 'other', value_normalised: (r.value_normalised ?? 0) + 3 }))];
    const layout = layoutChart(buildSeries(rows), O);
    expect(layout.stacks.length).toBe(5);
    for (const s of layout.stacks) { expect(s.date).toBe('2026-03-14'); expect(s.ids).toHaveLength(2); }
  });
});

describe('STORY-094 AC4 mixed units on the fixtures (fx04, all mmol/L): every point is on the mg/dL axis', () => {
  it('STORY-094 AC4 the lipid values of fx04 are drawn in mg/dL', () => {
    const s = buildSeries(rowsOf('fx04-mixed-units-mmol-umol-digital')).filter((x) => ['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'TG'].includes(x.markerCode));
    expect(s.length).toBe(4);
    for (const x of s) expect(x.unit, x.markerCode).toBe('mg/dL');
  });
});

describe('STORY-026 AC-6 the flags of fx13 give every status', () => {
  it('STORY-026 AC-6 fx13 has high, low and in-range values, each with its own shape', () => {
    const layout = layoutChart(buildSeries(rowsOf('fx13-flags-and-inequalities-digital')), O);
    const kinds = new Set(layout.points.map((p) => p.kind));
    expect(kinds.has('triangle-up')).toBe(true); expect(kinds.has('triangle-down')).toBe(true); expect(kinds.has('circle')).toBe(true);
  });
});
