// S5-B6 (STORY-026, STORY-027, STORY-016 AC-8, STORY-083 AC8): chart rows -> series, ready to draw (drawing is S5-B7). Pure: rows in, series out, no I/O, nothing logged.
// Each point carries its own report's band, its range status, and its marks (shape, icon and word key as well as the colour role the screen picks), and is never averaged or merged.
import { entryOf } from '../extraction/units.ts';
import config from './chart-config.json' with { type: 'json' };
import { defaultDisplayUnit, displayValue, fromCanonical } from './display-unit.ts';
import { statusDetail, UNKNOWN_FLAG_CODE, type RangeStatus } from './status.ts';

/** One row of `rpc/chart_values` (the function's columns, no others). Numbers may arrive as strings from numeric columns: they are read, never trusted. */
export interface ChartRow {
  id: string;
  profile_id?: string;
  document_id?: string | null;
  page_no?: number | null;
  marker_code: string | null;
  value_normalised: number | string | null;
  unit_normalised: string | null;
  value_original: string | null;
  unit_original: string | null;
  ref_low?: number | string | null;
  ref_high?: number | string | null;
  ref_range_text?: string | null;
  flag?: string | null;
  taken_on: string | null;
  verification_status: string;
  source_deleted: boolean;
}

/** PROVISIONAL (team lead, 21 Dec 2026) until design confirms it in S5-B7. Never above SERVER_MAX_MARKERS. */
export const MAX_SERIES: number = config.maxSeries;
/** The cap inside `chart_values`; a safety bound, not the chart's limit. */
export const SERVER_MAX_MARKERS: number = config.serverMaxMarkers;

export type MarkShape = 'triangle_up' | 'triangle_down' | 'circle' | 'diamond';
export interface Mark { shape: string; icon: string; wordKey: string }

/** Four statuses, four shapes, four icons, four words. The colour is a role the screen maps from tokens; it is never the only difference. */
export const STATUS_MARKS: Record<RangeStatus, Mark> = {
  high: { shape: 'triangle_up', icon: 'arrow_upward', wordKey: 'status.high' },
  low: { shape: 'triangle_down', icon: 'arrow_downward', wordKey: 'status.low' },
  in_range: { shape: 'circle', icon: 'check', wordKey: 'status.inRange' },
  no_range: { shape: 'diamond', icon: 'remove', wordKey: 'status.noRange' },
};
/** An `auto_accepted` point (not checked by a person): a hollow marker with the words "Unverified". */
export const UNVERIFIED_MARK: Mark = { shape: 'hollow', icon: 'help', wordKey: 'chart.unverified' };
/** A value whose report is in the trash or gone: a link-off badge with the words "Source deleted". */
export const SOURCE_DELETED_MARK: Mark = { shape: 'link_off_badge', icon: 'link_off', wordKey: 'chart.sourceDeleted' };
export const NO_RESULTS_WORD_KEY = 'chart.noResults';
/** Every word key a series, point or legend can carry: nothing that interprets a value (STORY-026 "no interpretation"). */
export const CHART_WORD_KEYS: readonly string[] = [
  ...Object.values(STATUS_MARKS).map((m) => m.wordKey), UNVERIFIED_MARK.wordKey, SOURCE_DELETED_MARK.wordKey, NO_RESULTS_WORD_KEY,
];

export interface SeriesPoint {
  id: string;
  /** 'YYYY-MM-DD' as stored. */
  date: string;
  /** The date at 00:00 UTC in ms, for placing the point by date (STORY-027 AC-4). */
  t: number;
  /** In the series unit, unrounded: for the position on the chart. */
  value: number;
  /** The same value rounded for reading (STORY-094). */
  valueText: string;
  unit: string;
  band: { low: number | null; high: number | null } | null;
  status: RangeStatus;
  mark: Mark;
  verified: boolean;
  unverifiedMark: Mark | null;
  sourceDeleted: boolean;
  sourceDeletedMark: Mark | null;
  reported: { value: string | null; unit: string | null };
}

export interface LegendEntry { wordKey: string; mark: Mark }
export interface SeriesStyle { pattern: 'solid' | 'dashed' | 'dotted' | 'dash_dot'; shape: 'circle' | 'square'; colorIndex: number }

export interface Series {
  markerCode: string;
  name: string;
  unit: string | null;
  points: SeriesPoint[];
  /** No line is drawn for fewer than two points. */
  lineSegments: number;
  empty: boolean;
  legend: LegendEntry[];
  /** Words for an empty series: the legend says "No results". */
  emptyWordKey: string | null;
  style: SeriesStyle;
  /** Values that could not be placed with the others (unit not convertible, no date): counted, never dropped silently. */
  unplotted: number;
  /** Registered log codes (log-codes.json) for things seen while building, without any value. */
  logCodes: string[];
}

const PATTERNS: SeriesStyle['pattern'][] = ['solid', 'dashed', 'dotted', 'dash_dot'];
const SHAPES: SeriesStyle['shape'][] = ['circle', 'square'];
/** Style for the n-th series: pattern and shape together are unique for the first PATTERNS x SHAPES (8) series, so no two differ by colour alone (STORY-027 AC-5). */
export function styleFor(index: number): SeriesStyle {
  const n = Math.max(0, Math.floor(index));
  return { pattern: PATTERNS[n % PATTERNS.length] as SeriesStyle['pattern'], shape: SHAPES[Math.floor(n / PATTERNS.length) % SHAPES.length] as SeriesStyle['shape'], colorIndex: n };
}

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  return null;
};
const DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const dateMs = (s: string | null): number | null => {
  const m = s ? DATE.exec(s) : null;
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const ELIGIBLE = new Set(['auto_accepted', 'confirmed']);

function pointOf(r: ChartRow, code: string, logCodes: Set<string>): SeriesPoint | null {
  const date = r.taken_on ? (DATE.exec(r.taken_on)?.[0] ?? null) : null;
  const t = date ? dateMs(date) : null;
  if (date === null || t === null) return null;
  const disp = displayValue({ marker_code: code, value_original: r.value_original, unit_original: r.unit_original, value_normalised: num(r.value_normalised), unit_normalised: r.unit_normalised });
  if (disp.amount === null || disp.unit === null) return null;
  const low = num(r.ref_low); const high = num(r.ref_high);
  // the status compares the value with the row's own range, both as stored (the same unit)
  const s = statusDetail({ flag: r.flag, value: num(r.value_normalised) ?? disp.amount, refLow: low, refHigh: high });
  if (s.unknownFlag) logCodes.add(UNKNOWN_FLAG_CODE);
  const toShown = (b: number | null): number | null => (b === null ? null : fromCanonical(code, b));
  const bandLow = toShown(low); const bandHigh = toShown(high);
  const verified = r.verification_status === 'confirmed';
  return {
    id: r.id, date, t, value: disp.amount, valueText: disp.value, unit: disp.unit,
    band: bandLow === null && bandHigh === null ? null : { low: bandLow, high: bandHigh },
    status: s.status, mark: STATUS_MARKS[s.status],
    verified, unverifiedMark: verified ? null : UNVERIFIED_MARK,
    sourceDeleted: r.source_deleted === true, sourceDeletedMark: r.source_deleted === true ? SOURCE_DELETED_MARK : null,
    reported: disp.reported,
  };
}

function legendOf(points: SeriesPoint[]): LegendEntry[] {
  const out: LegendEntry[] = [];
  for (const st of ['high', 'low', 'in_range', 'no_range'] as const) if (points.some((p) => p.status === st)) out.push({ wordKey: STATUS_MARKS[st].wordKey, mark: STATUS_MARKS[st] });
  if (points.some((p) => !p.verified)) out.push({ wordKey: UNVERIFIED_MARK.wordKey, mark: UNVERIFIED_MARK });
  if (points.some((p) => p.sourceDeleted)) out.push({ wordKey: SOURCE_DELETED_MARK.wordKey, mark: SOURCE_DELETED_MARK });
  return out;
}

/**
 * One series per marker, in the order of `opts.markers` (a marker with no rows gives an empty series) or, without it, of first appearance.
 * Only `auto_accepted` and `confirmed` rows are used, whatever the caller passed in. Several values on one day all stay, ordered by date then id.
 */
export function buildSeries(rows: readonly ChartRow[], opts: { markers?: readonly string[] } = {}): Series[] {
  const byMarker = new Map<string, ChartRow[]>();
  for (const code of opts.markers ?? []) byMarker.set(code, []);
  for (const r of rows) {
    if (!r.marker_code || !ELIGIBLE.has(r.verification_status)) continue;
    if (opts.markers && !byMarker.has(r.marker_code)) continue;
    const list = byMarker.get(r.marker_code);
    if (list) list.push(r); else byMarker.set(r.marker_code, [r]);
  }
  let index = 0;
  return [...byMarker.entries()].map(([code, list]) => {
    const logCodes = new Set<string>();
    const points: SeriesPoint[] = [];
    let unplotted = 0;
    for (const r of list) { const p = pointOf(r, code, logCodes); if (p) points.push(p); else unplotted += 1; }
    points.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return {
      markerCode: code, name: entryOf(code)?.name ?? code, unit: points[0]?.unit ?? defaultDisplayUnit(code), points,
      lineSegments: Math.max(0, points.length - 1), empty: points.length === 0, legend: legendOf(points),
      emptyWordKey: points.length === 0 ? NO_RESULTS_WORD_KEY : null, style: styleFor(index++), unplotted, logCodes: [...logCodes],
    };
  });
}

export type AddSeriesResult =
  | { ok: true; markers: string[] }
  | { ok: false; messageKey: 'chart.tooMany' | 'chart.differentUnit' | 'chart.unknownMarker'; markers: string[] };

/**
 * Add a marker to the chart's set. Refused (the set is unchanged) when the set is full (STORY-027 AC-7) or the marker's display unit differs from the chart's
 * (AC-6, working interpretation A of Q13: never a shared axis for unlike units).
 */
export function addSeries(current: readonly string[], code: string, o: { maxSeries?: number } = {}): AddSeriesResult {
  const markers = [...current];
  if (markers.includes(code)) return { ok: true, markers };
  if (!entryOf(code)) return { ok: false, messageKey: 'chart.unknownMarker', markers };
  if (markers.length >= (o.maxSeries ?? MAX_SERIES)) return { ok: false, messageKey: 'chart.tooMany', markers };
  const first = markers[0];
  if (first !== undefined && defaultDisplayUnit(first) !== defaultDisplayUnit(code)) return { ok: false, messageKey: 'chart.differentUnit', markers };
  return { ok: true, markers: [...markers, code] };
}

export interface ChartAxis { startMs: number; endMs: number; years: { year: number; x: number }[] }

/** The time axis for a set of series: every year from the first to the last point is labelled, and `x` is the fraction of the axis (0 to 1) by date, so gaps stay uneven (AC-4). Null with no points. */
export function buildAxis(series: readonly Series[]): ChartAxis | null {
  const ts = series.flatMap((s) => s.points.map((p) => p.t));
  if (ts.length === 0) return null;
  const first = new Date(Math.min(...ts)).getUTCFullYear();
  const last = new Date(Math.max(...ts)).getUTCFullYear();
  const startMs = Date.UTC(first, 0, 1); const endMs = Date.UTC(last + 1, 0, 1);
  const years = [];
  for (let y = first; y <= last; y++) years.push({ year: y, x: (Date.UTC(y, 0, 1) - startMs) / (endMs - startMs) });
  return { startMs, endMs, years };
}
export const xOf = (axis: ChartAxis, t: number): number => (t - axis.startMs) / (axis.endMs - axis.startMs);
