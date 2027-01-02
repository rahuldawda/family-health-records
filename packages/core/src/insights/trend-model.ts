// S5-B7 (STORY-026, STORY-027, STORY-094 AC2, STORY-084): the pure model behind the Trends tab, a trend, its point details and the "Add a test" sheet. Series and rows in,
// plain view data out. No I/O, nothing logged. The rules of one chart (one unit, at most `maxSeries` series, one selected band) are chart.ts's; this file only arranges them.
import { getMarker, markerCodes } from '../markers/index.ts';
import { addSeries, chartConfig, emptyChart, type Chart } from './chart.ts';
import { displayValue } from './display-unit.ts';
import { findSeries, isOwnKey, ownNameKey, ownNameOf, seriesName } from './own-tests.ts';
import { approxBound, rangeText, signedRange, statusWord } from './point-text.ts';
import { isSigned, latestOf, resultsOf, signedOf, type ChartRow, type Point, type Result, type Series, type SignedResult } from './series.ts';
import { limitWord, type Status } from './status.ts';

/** The plain group names of the list. A marker's group comes from its first dictionary panel that has one here; other panels keep their own name. */
const PANEL_GROUP: Record<string, string> = {
  'Lipid profile': 'cholesterol', 'Blood sugar': 'sugar', 'Diabetes screen': 'sugar', 'Glycosylated hemoglobin': 'sugar', 'Thyroid profile': 'thyroid',
  'Liver function test': 'liver', 'Kidney function test': 'kidney', 'Renal profile': 'kidney',
  CBC: 'bloodCount', 'Complete Blood Count': 'bloodCount', Haemogram: 'bloodCount', 'CBC differential': 'bloodCount', Haematology: 'bloodCount', 'Vitamin profile': 'vitamins',
  Electrolytes: 'electrolytes', 'Urine routine': 'urine', 'Urine analysis': 'urine', 'Complete urine examination': 'urine', 'Microscopic examination': 'urine',
  // STORY-123. Calcium, phosphorus and magnesium stay under Electrolytes, so "Minerals" alone names no group. Tumour markers stay under "Other tests", so that no heading frightens anyone.
  'Iron profile': 'iron', 'Coagulation profile': 'clotting', 'Cardiac markers': 'heart', 'Hormone profile': 'hormones', 'Fertility profile': 'hormones', Immunology: 'immunity', Serology: 'infections', 'Fever profile': 'infections',
  'Toxic elements': 'minerals',
};
/** Group keys in the order the list shows them. The catalogue has the words (`trends.group.<key>`). */
export const GROUP_ORDER = ['cholesterol', 'sugar', 'thyroid', 'liver', 'kidney', 'bloodCount', 'iron', 'clotting', 'vitamins', 'electrolytes', 'minerals', 'heart', 'hormones', 'immunity', 'infections', 'urine', 'other'] as const;
export type GroupKey = (typeof GROUP_ORDER)[number];

export function groupOf(markerCode: string): GroupKey {
  const panels = (getMarker(markerCode)?.panels as string[] | undefined) ?? [];
  for (const p of panels) { const g = PANEL_GROUP[p]; if (g) return g as GroupKey; }
  return 'other';
}

/** The name of a test from the dictionary (never from report text). An unknown code is shown as its code, which is never health text. A series is named with `seriesName`: it may be an own test. */
export const markerName = (code: string): string => getMarker(code)?.name ?? code;

export type PresetKey = 'cholesterol' | 'sugar' | 'thyroid' | 'kidney';
/** The groups as Trends shows them on a laptop (STORY-133, look/components.md section 9), and as most laboratories print them. */
const PAPER_ORDER: readonly GroupKey[] = ['bloodCount', 'sugar', 'cholesterol', 'liver', 'kidney', 'electrolytes', 'thyroid', 'vitamins', 'urine', 'other'];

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

export { latestOf };

export interface TestEntry {
  code: string; name: string; group: GroupKey;
  /** The unit of the newest result: the printed one when it is signed. */
  unit: string; count: number;
  latest: Result; /** The newest result's value as the row shows it ("142", "<50"). */ latestText: string;
  lastDate: string; status: Status; verified: boolean; sourceDeleted: boolean;
  /** The newest result's printed range decides nothing: no status, these words. */
  unread?: Point['unread'];
}
const hasResults = (s: Series): boolean => s.points.length > 0 || signedOf(s).length > 0;
export function testEntry(s: Series): TestEntry | null {
  if (!hasResults(s)) return null;
  const latest = latestOf(s);
  return {
    code: s.markerCode, name: seriesName(s), group: groupOf(s.markerCode), unit: isSigned(latest) ? latest.unit : s.unit, count: s.points.length + signedOf(s).length,
    latest, latestText: isSigned(latest) ? latest.text : String(latest.value), lastDate: latest.date, status: latest.status, verified: latest.verified, sourceDeleted: latest.sourceDeleted,
    ...(!isSigned(latest) && latest.unread ? { unread: latest.unread } : {}),
  };
}

export interface TestGroup { key: GroupKey; tests: TestEntry[] }
/** The tests with results, grouped in list order; tests inside a group by name. Empty groups are left out. */
export function testGroups(series: readonly Series[], query = ''): TestGroup[] {
  const q = foldText(query);
  const entries = series.filter((s) => found(s, query, q)).map(testEntry).filter((e): e is TestEntry => e !== null);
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
/** A series answers a search by its names; an own test by the name on the report, in any script. */
function found(s: Series, query: string, folded: string): boolean {
  if (s.ownName === undefined) return matchesQuery(s.markerCode, folded);
  const typed = ownNameKey(query);
  return typed === '' ? folded === '' : ownNameKey(s.ownName).includes(typed);
}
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
/** A test with nothing to draw stands alone on a chart with no unit, so no series can ever be added to it by a matching unit. */
const listOnlyChart = (s: Series): Chart => ({ unit: null, series: [s], selectedBandOf: null });
/** One chart of one test. */
export function chartOfTest(code: string, series: readonly Series[]): Chart | null {
  const s = findSeries(series, code);
  if (!s || !hasResults(s)) return null;
  if (s.points.length === 0) return listOnlyChart(s);
  const r = addSeries(emptyChart(), s);
  return r.ok ? { ...r.chart, selectedBandOf: s.markerCode } : null;
}
/** The charts of a preset: the tests that have results, in preset order, one chart per unit (the first of a unit starts its chart); at most `maxSeries` on one. A test with only signed results has its own. */
export function chartsOfPreset(key: PresetKey, series: readonly Series[]): Chart[] {
  const charts: Chart[] = [];
  for (const code of PRESETS[key]) {
    const s = series.find((x) => x.markerCode === code && hasResults(x));
    if (!s) continue;
    if (s.points.length === 0) { charts.push(listOnlyChart(s)); continue; }
    const i = charts.findIndex((c) => c.unit === s.unit);
    if (i < 0) { const r = addSeries(emptyChart(), s); if (r.ok) charts.push({ ...r.chart, selectedBandOf: s.markerCode }); continue; }
    const r = addSeries(charts[i]!, s);
    if (r.ok) charts[i] = r.chart;
  }
  return charts;
}
/** The presets that have at least one test with results. */
export const presetsWithResults = (series: readonly Series[], calm: boolean): PresetKey[] =>
  presetKeysFor(calm).filter((k) => PRESETS[k].some((code) => series.some((s) => s.markerCode === code && hasResults(s))));

export interface AddOption { code: string; name: string; /** 'not_drawn': the test has only signed results, so there is nothing to draw. */ reason: 'different_unit' | 'not_drawn' | null; hasResults: boolean; /** Already a series of this chart: listed as chosen, and cannot be added twice. */ onChart: boolean }
/** The tests the "Add a test" sheet lists: those with results for this person; one already on the chart is listed as chosen; another unit is listed with its reason (never hidden). */
export function addOptions(chart: Chart, series: readonly Series[], query = ''): AddOption[] {
  const q = foldText(query);
  return series
    .filter((s) => hasResults(s) && found(s, query, q))
    .map((s) => {
      const onChart = chart.series.some((c) => c.markerCode === s.markerCode);
      const reason: AddOption['reason'] = onChart ? null : s.points.length === 0 ? 'not_drawn' : chart.unit !== null && (chart.unit !== s.unit || s.unit === '') ? 'different_unit' : null;
      return { code: s.markerCode, name: seriesName(s), reason, hasResults: true, onChart };
    })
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
/** The name beside one result: an own test as its own report prints it. */
const nameFor = (key: string, row: ChartRow | undefined): string => (isOwnKey(key) ? (row && ownNameOf(row)) ?? '' : markerName(key));
export function pointInfo(p: Point, row: ChartRow | undefined, markerCode: string, words?: Parameters<typeof statusWord>[1]): PointInfo {
  const shown = row ? displayValue(row) : null;
  const printedUnit = row?.unit_original ?? null;
  const differs = !!shown && shown.converted && printedUnit !== null;
  const printedBand = row && differs ? { low: row.ref_low, high: row.ref_high } : null;
  const pr = printedBand ? rangeText(printedBand, undefined, limitWord({ refLow: printedBand.low, refHigh: printedBand.high, refText: row?.ref_range_text ?? null, unit: printedUnit })) : null;
  let approx: string | null = null;
  if (printedBand && p.band) {
    const texts = printedBoundTexts(row?.ref_range_text ?? null, printedBand.low, printedBand.high);
    const lo = p.band.low !== null && texts.low !== null ? approxBound(p.band.low, texts.low) : null;
    const hi = p.band.high !== null && texts.high !== null ? approxBound(p.band.high, texts.high) : null;
    approx = lo !== null && hi !== null ? `${lo} to ${hi} ${p.unit}` : hi !== null ? `${hi} ${p.unit}` : lo !== null ? `${lo} ${p.unit}` : null;
  }
  return {
    id: p.id, seriesKey: markerCode, seriesName: nameFor(markerCode, row), date: p.date, status: p.status, statusWord: p.unread ? '' : statusWord(p.status, words),
    valueText: shown && shown.value !== null ? shown.text : String(p.value), unit: shown && shown.value !== null ? shown.unit : p.unit,
    rangeText: p.status === 'no_range' ? null : rangeText(p.band, undefined, p.limit),
    verified: p.verified, sourceDeleted: p.sourceDeleted,
    reported: differs && shown ? { text: shown.reported.text, unit: shown.reported.unit } : null,
    printedRange: pr && printedUnit !== null ? { text: pr, unit: printedUnit } : null,
    approxRange: approx,
    documentId: row?.document_id ?? null, pageNo: row?.page_no ?? null,
  };
}
/** A signed result as the same info: as printed, never converted, so there is no "Reported as". It has no point details; this serves "See on report". */
function signedInfo(r: SignedResult, row: ChartRow | undefined, markerCode: string): PointInfo {
  return {
    id: r.id, seriesKey: markerCode, seriesName: nameFor(markerCode, row), date: r.date, status: r.status, statusWord: statusWord(r.status),
    valueText: r.text, unit: r.unit, rangeText: r.status === 'no_range' ? null : signedRange(r), verified: r.verified, sourceDeleted: r.sourceDeleted,
    reported: null, printedRange: null, approxRange: null, documentId: row?.document_id ?? null, pageNo: row?.page_no ?? null,
  };
}
/** Info for every result of a series, by id. */
export function seriesInfo(s: Series, rowsById: ReadonlyMap<string, ChartRow>): Map<string, PointInfo> {
  return new Map(resultsOf(s).map((r) => [r.id, isSigned(r) ? signedInfo(r, rowsById.get(r.id), s.markerCode) : pointInfo(r, rowsById.get(r.id), s.markerCode)] as const));
}

/** What one chart says about results it does not draw (SIGNED-VALUES.md section 3). */
export interface ChartNotes {
  /** No test of this chart has a point: there is no chart, only the sentence and the table. */
  nothingDrawn: boolean;
  /** The tests whose newest result is signed, in the chart's order. */
  newest: Array<{ markerCode: string; result: SignedResult }>;
  /** The signed results those lines do not name; `besides` when such a line is there ("other" results). Null when there is none. */
  notDrawn: { count: number; besides: boolean } | null;
}
export function chartNotes(series: readonly Series[]): ChartNotes {
  if (series.length > 0 && series.every((s) => s.points.length === 0)) return { nothingDrawn: true, newest: [], notDrawn: null };
  const newest = series.flatMap((s) => {
    if (signedOf(s).length === 0) return [];
    const result = latestOf(s);
    return isSigned(result) ? [{ markerCode: s.markerCode, result }] : [];
  });
  const count = series.reduce((n, s) => n + signedOf(s).length, 0) - newest.length;
  return { nothingDrawn: false, newest, notDrawn: count > 0 ? { count, besides: newest.length > 0 } : null };
}
export const rowsById = (rows: readonly ChartRow[]): Map<string, ChartRow> => new Map(rows.map((r) => [r.id, r] as const));
export const MAX_SERIES = chartConfig.maxSeries;

export interface TrendCell extends TestEntry { /** Not from the newest report with a result: the cell says its date. */ older: boolean; series: Series }
export interface TrendGrid { groups: { key: GroupKey; /** The preset that draws tests of this group in one chart, when it has more than one of them. */ preset: PresetKey | null; cells: TrendCell[] }[]; /** The first and the last day of all results: every small chart spans them. */ from: string; to: string }
/** STORY-133: every test with a result as a cell, in groups, tests in the dictionary's order. Null with no result. */
export function trendGrid(series: readonly Series[]): TrendGrid | null {
  const cells = series.flatMap((s) => { const e = testEntry(s); return e ? [{ ...e, series: s }] : []; });
  if (cells.length === 0) return null;
  const to = cells.reduce((d, c) => (c.lastDate > d ? c.lastDate : d), '');
  const from = series.flatMap((s) => resultsOf(s)).reduce((d, r) => (r.date < d ? r.date : d), to);
  const place = new Map(markerCodes().map((c, i) => [c, i] as const));
  const presets = presetsWithResults([...series], true);
  const groups = PAPER_ORDER.map((key) => ({
    key, preset: presets.find((k) => k === key && PRESETS[k].filter((c) => cells.some((x) => x.code === c)).length > 1) ?? null,
    cells: cells.filter((c) => c.group === key).sort((a, b) => (place.get(a.code) ?? 1e6) - (place.get(b.code) ?? 1e6)).map((c) => ({ ...c, older: c.lastDate !== to })),
  })).filter((g) => g.cells.length > 0);
  return { groups, from, to };
}
