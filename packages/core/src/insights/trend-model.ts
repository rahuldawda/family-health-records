// S5-B7 (STORY-026, STORY-027, STORY-094 AC2, STORY-084): the pure model behind the Trends tab, a trend, its point details and the "Add a test" sheet. Series and rows in,
// plain view data out. No I/O, nothing logged. The rules of one chart (one unit, at most `maxSeries` series, one selected band) are chart.ts's; this file only arranges them.
import { getMarker } from '../markers/index.ts';
import { addSeries, chartConfig, emptyChart, type Chart } from './chart.ts';
import { displayValue } from './display-unit.ts';
import { approxBound, rangeText, statusWord } from './point-text.ts';
import type { ChartRow, Point, Series } from './series.ts';
import type { Status } from './status.ts';

/** The plain group names of the list. A marker's group comes from its first dictionary panel that has one here; other panels keep their own name. */
const PANEL_GROUP: Record<string, string> = {
  'Lipid profile': 'cholesterol', 'Blood sugar': 'sugar', 'Diabetes screen': 'sugar', 'Glycosylated hemoglobin': 'sugar', 'Thyroid profile': 'thyroid',
  'Liver function test': 'liver', 'Kidney function test': 'kidney', 'Renal profile': 'kidney',
  CBC: 'bloodCount', 'Complete Blood Count': 'bloodCount', Haemogram: 'bloodCount', 'CBC differential': 'bloodCount', 'Vitamin profile': 'vitamins',
  Electrolytes: 'electrolytes', 'Urine routine': 'urine', 'Urine analysis': 'urine', 'Complete urine examination': 'urine', 'Microscopic examination': 'urine',
};
/** Group keys in the order the list shows them. The catalogue has the words (`trends.group.<key>`). */
export const GROUP_ORDER = ['cholesterol', 'sugar', 'thyroid', 'liver', 'kidney', 'bloodCount', 'vitamins', 'electrolytes', 'urine', 'other'] as const;
export type GroupKey = (typeof GROUP_ORDER)[number];

export function groupOf(markerCode: string): GroupKey {
  const panels = (getMarker(markerCode)?.panels as string[] | undefined) ?? [];
  for (const p of panels) { const g = PANEL_GROUP[p]; if (g) return g as GroupKey; }
  return 'other';
}

/** The name of a test from the dictionary (never from report text). An unknown code is shown as its code, which is never health text. */
export const markerName = (code: string): string => getMarker(code)?.name ?? code;

export type PresetKey = 'cholesterol' | 'sugar' | 'thyroid' | 'kidney';
/** The presets: which tests open together. A preset with tests of different units opens as one chart per unit (A-Q13). */
export const PRESETS: Record<PresetKey, readonly string[]> = {
  cholesterol: ['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'TG'],
  sugar: ['GLU_FASTING', 'HBA1C'],
  thyroid: ['TSH', 'FT3', 'FT4'],
  kidney: ['CREAT', 'UREA', 'URIC_ACID'],
};
export const PRESET_ORDER: readonly PresetKey[] = ['cholesterol', 'sugar', 'thyroid', 'kidney'];
/** Standard shows the first three; Calm adds Kidney (contract TR-1). */
export const presetKeysFor = (calm: boolean): readonly PresetKey[] => (calm ? PRESET_ORDER : PRESET_ORDER.slice(0, 3));

/** The last point of a series in date order (ties by id), the one a list row and a summary line show. */
export const latestOf = (s: Series): Point => s.points[s.points.length - 1]!;

export interface TestEntry {
  code: string; name: string; group: GroupKey; unit: string; count: number;
  latest: Point; lastDate: string; status: Status; verified: boolean; sourceDeleted: boolean;
}
export function testEntry(s: Series): TestEntry | null {
  if (s.points.length === 0) return null;
  const latest = latestOf(s);
  return { code: s.markerCode, name: markerName(s.markerCode), group: groupOf(s.markerCode), unit: s.unit, count: s.points.length, latest, lastDate: latest.date, status: latest.status, verified: latest.verified, sourceDeleted: latest.sourceDeleted };
}

export interface TestGroup { key: GroupKey; tests: TestEntry[] }
/** The tests with results, grouped in list order; tests inside a group by name. Empty groups are left out. */
export function testGroups(series: readonly Series[], query = ''): TestGroup[] {
  const q = foldText(query);
  const entries = series.map(testEntry).filter((e): e is TestEntry => e !== null).filter((e) => q === '' || matchesQuery(e.code, q));
  return GROUP_ORDER.map((key) => ({ key, tests: entries.filter((e) => e.group === key).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.tests.length > 0);
}

// ---- search: the test's name, its dictionary synonyms, abbreviations and known misspellings; also a small typo (one letter wrong) in a word of at least 4 letters ----
const foldText = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function within1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
const namesOf = (code: string): string[] => {
  const e = getMarker(code) as (Record<string, unknown> & { name?: string }) | undefined;
  if (!e) return [code];
  const list = (k: string): string[] => (Array.isArray(e[k]) ? (e[k] as unknown[]).filter((x): x is string => typeof x === 'string') : []);
  return [e.name ?? code, ...list('synonyms'), ...list('abbreviations'), ...list('misspellings')];
};
/** True when the query is part of the test's name, a synonym, an abbreviation or a known misspelling, or is one letter off a word of it. */
export function matchesQuery(code: string, folded: string): boolean {
  if (folded === '') return true;
  const words = folded.split(' ');
  return namesOf(code).some((n) => {
    const f = foldText(n);
    if (f.includes(folded)) return true;
    const fw = f.split(' ');
    return words.every((w) => fw.some((x) => x.startsWith(w) || (w.length >= 4 && within1(w, x.slice(0, w.length)))));
  });
}

// ---- charts ----
export interface ChartPlan { chart: Chart; codes: string[] }
/** One chart of one test. */
export function chartOfTest(code: string, series: readonly Series[]): Chart | null {
  const s = series.find((x) => x.markerCode === code);
  if (!s || s.points.length === 0) return null;
  const r = addSeries(emptyChart(), s);
  return r.ok ? { ...r.chart, selectedBandOf: s.markerCode } : null;
}
/** The charts of a preset: the tests that have results, in preset order, one chart per unit (the first of a unit starts its chart); at most `maxSeries` on one. */
export function chartsOfPreset(key: PresetKey, series: readonly Series[]): Chart[] {
  const charts: Chart[] = [];
  for (const code of PRESETS[key]) {
    const s = series.find((x) => x.markerCode === code && x.points.length > 0);
    if (!s) continue;
    const i = charts.findIndex((c) => c.unit === s.unit);
    if (i < 0) { const r = addSeries(emptyChart(), s); if (r.ok) charts.push({ ...r.chart, selectedBandOf: s.markerCode }); continue; }
    const r = addSeries(charts[i]!, s);
    if (r.ok) charts[i] = r.chart;
  }
  return charts;
}
/** The presets that have at least one test with results. */
export const presetsWithResults = (series: readonly Series[], calm: boolean): PresetKey[] =>
  presetKeysFor(calm).filter((k) => PRESETS[k].some((code) => series.some((s) => s.markerCode === code && s.points.length > 0)));

export interface AddOption { code: string; name: string; reason: 'different_unit' | null; hasResults: boolean; /** Already a series of this chart: listed as chosen, and cannot be added twice. */ onChart: boolean }
/** The tests the "Add a test" sheet lists: those with results for this person; one already on the chart is listed as chosen; another unit is listed with its reason (never hidden). */
export function addOptions(chart: Chart, series: readonly Series[], query = ''): AddOption[] {
  const q = foldText(query);
  return series
    .filter((s) => s.points.length > 0 && (q === '' || matchesQuery(s.markerCode, q)))
    .map((s) => { const onChart = chart.series.some((c) => c.markerCode === s.markerCode); return { code: s.markerCode, name: markerName(s.markerCode), reason: !onChart && chart.unit !== null && chart.unit !== s.unit ? ('different_unit' as const) : null, hasResults: true, onChart }; })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Selects the series whose band is drawn. Pressing the selected one changes nothing, so the band is never left without a series. */
export function selectBand(chart: Chart, code: string): Chart {
  return chart.series.some((s) => s.markerCode === code) ? { ...chart, selectedBandOf: code } : chart;
}

// ---- one point, ready to draw and to read ----
export interface PointInfo {
  id: string; seriesKey: string; seriesName: string; date: string; status: Status; statusWord: string;
  valueText: string; unit: string; rangeText: string | null;
  verified: boolean; sourceDeleted: boolean;
  /** "Reported as 3.7 mmol/L": only when the report's unit differed from the unit shown (STORY-094 AC2). */
  reported: { text: string; unit: string } | null;
  /** The range as the report printed it, when its unit differed ("under 2.6 mmol/L"). */
  printedRange: { text: string; unit: string } | null;
  /** Our converted range, with the printed bound's significant figures, as "100 mg/dL" ("70 to 100 mg/dL"); null when nothing was converted. */
  approxRange: string | null;
  documentId: string | null; pageNo: number | null;
}
/** The printed bounds as text ("2.60"), read from the printed range text in order; when the text does not hold the expected numbers, the stored number's own text. */
export function printedBoundTexts(refText: string | null, low: number | null, high: number | null): { low: string | null; high: string | null } {
  const nums = (refText ?? '').match(/\d+(?:\.\d+)?/g) ?? [];
  if (low !== null && high !== null) return nums.length === 2 ? { low: nums[0]!, high: nums[1]! } : { low: String(low), high: String(high) };
  const one = nums.length === 1 ? nums[0]! : null;
  return { low: low !== null ? one ?? String(low) : null, high: high !== null ? one ?? String(high) : null };
}
export function pointInfo(p: Point, row: ChartRow | undefined, markerCode: string, words?: Parameters<typeof statusWord>[1]): PointInfo {
  const shown = row ? displayValue(row) : null;
  const printedUnit = row?.unit_original ?? null;
  const differs = !!shown && shown.converted && printedUnit !== null;
  const printedBand = row && differs ? { low: row.ref_low, high: row.ref_high } : null;
  const pr = printedBand ? rangeText(printedBand) : null;
  let approx: string | null = null;
  if (printedBand && p.band) {
    const texts = printedBoundTexts(row?.ref_range_text ?? null, printedBand.low, printedBand.high);
    const lo = p.band.low !== null && texts.low !== null ? approxBound(p.band.low, texts.low) : null;
    const hi = p.band.high !== null && texts.high !== null ? approxBound(p.band.high, texts.high) : null;
    approx = lo !== null && hi !== null ? `${lo} to ${hi} ${p.unit}` : hi !== null ? `${hi} ${p.unit}` : lo !== null ? `${lo} ${p.unit}` : null;
  }
  return {
    id: p.id, seriesKey: markerCode, seriesName: markerName(markerCode), date: p.date, status: p.status, statusWord: statusWord(p.status, words),
    valueText: shown && shown.value !== null ? shown.text : String(p.value), unit: shown && shown.value !== null ? shown.unit : p.unit,
    rangeText: p.status === 'no_range' ? null : rangeText(p.band),
    verified: p.verified, sourceDeleted: p.sourceDeleted,
    reported: differs && shown ? { text: shown.reported.text, unit: shown.reported.unit } : null,
    printedRange: pr && printedUnit !== null ? { text: pr, unit: printedUnit } : null,
    approxRange: approx,
    documentId: row?.document_id ?? null, pageNo: row?.page_no ?? null,
  };
}
/** Info for every point of a series, by point id. */
export function seriesInfo(s: Series, rowsById: ReadonlyMap<string, ChartRow>): Map<string, PointInfo> {
  return new Map(s.points.map((p) => [p.id, pointInfo(p, rowsById.get(p.id), s.markerCode)] as const));
}
export const rowsById = (rows: readonly ChartRow[]): Map<string, ChartRow> => new Map(rows.map((r) => [r.id, r] as const));
export const MAX_SERIES = chartConfig.maxSeries;
