// S5-B6 (STORY-026, STORY-016 AC-8, STORY-083 AC8): chart rows -> series, ready to draw (drawing is S5-B7). Pure: rows in, series out, no I/O, nothing logged.
// The value and unit of a point are the stored normalised ones (S5-A1: mg/dL where the dictionary lists it), so one marker is on one axis whatever the reports printed.
// Each point carries its own report's band, its range status, and marks (icon, word key and colour role; a shape for confirmed or unverified); never averaged or merged.
import { entryOf, foldUnit, isPlainNumber, normaliseValue } from '../extraction/units.ts';
import { formatDisplay, roundHalfAway } from './display-unit.ts';
import { statusOf, type Status } from './status.ts';

/** Exactly the columns of `public.chart_values`, in the function's order (security note S5-B6 2.4). */
export interface ChartRow {
  id: string;
  profile_id: string;
  document_id: string | null;
  page_no: number | null;
  marker_code: string | null;
  value_normalised: number | null;
  unit_normalised: string | null;
  value_original: string | null;
  unit_original: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_range_text: string | null;
  flag: string | null;
  taken_on: string | null;
  verification_status: 'auto_accepted' | 'confirmed' | 'pending' | 'rejected';
  source_deleted: boolean;
}
export const CHART_COLUMNS: readonly string[] = [
  'id', 'profile_id', 'document_id', 'page_no', 'marker_code', 'value_normalised', 'unit_normalised', 'value_original', 'unit_original',
  'ref_low', 'ref_high', 'ref_range_text', 'flag', 'taken_on', 'verification_status', 'source_deleted',
];

export interface StatusMark { icon: string; wordKey: string; colorRole: string }
/** Four states, four icons, four words (and a colour role each). Same names as packages/ui/src/range-status.ts (contract S5-B6). */
export const STATUS_MARKS: Record<Status, StatusMark> = {
  high: { icon: 'arrow_upward', wordKey: 'status.high', colorRole: 'statusHigh' },
  low: { icon: 'arrow_downward', wordKey: 'status.low', colorRole: 'statusLow' },
  in_range: { icon: 'check_circle', wordKey: 'status.inRange', colorRole: 'statusInRange' },
  no_range: { icon: 'remove', wordKey: 'status.noRange', colorRole: 'statusNoRange' },
};

/** Point shapes (tokens.md section 4 names circle, hollow and the link-off badge): confirmed solid, unverified hollow. */
export const SHAPE_CONFIRMED = 'circle';
export const SHAPE_UNVERIFIED = 'hollow_circle';
export const SHAPE_SOURCE_DELETED = 'link_off_badge';

export interface Point {
  id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  value: number;
  unit: string;
  band: { low: number | null; high: number | null } | null;
  status: Status;
  mark: StatusMark;
  shape: string;
  verified: boolean;
  sourceDeleted: boolean;
}
export interface LegendEntry { kind: 'confirmed' | 'unverified' | 'source_deleted'; shape: string; /** The confirmed entry has no word: solid is the plain case (TL decision, 22 Dec 2026). */ wordKey?: string }
export interface Series { markerCode: string; unit: string; points: Point[]; legend: LegendEntry[] }

const LEGEND: Record<LegendEntry['kind'], LegendEntry> = {
  confirmed: { kind: 'confirmed', shape: SHAPE_CONFIRMED },
  unverified: { kind: 'unverified', shape: SHAPE_UNVERIFIED, wordKey: 'status.unverified' },
  source_deleted: { kind: 'source_deleted', shape: SHAPE_SOURCE_DELETED, wordKey: 'status.sourceDeleted' },
};

/** The printed bounds in the unit of the point (unit_normalised). Same unit printed: as printed. Another unit: the dictionary's conversion, rounded as the value is. Unknown unit or marker: null (the printed range text stays on the row). */
function bandOf(r: ChartRow, low: number | null, high: number | null): Point['band'] {
  if (low === null && high === null) return null;
  if (r.unit_original !== null && r.unit_normalised !== null && foldUnit(r.unit_original) === foldUnit(r.unit_normalised)) return { low, high };
  if (!r.marker_code) return null;
  // no printed unit converts only where the dictionary lists the empty unit (a ratio or pH); for any other marker normaliseValue says unit_missing
  const n = normaliseValue({ markerCode: r.marker_code, value: '0', unit: r.unit_original, refLow: low, refHigh: high });
  if (n.reason !== 'ok') return null;
  // display_decimals (dictionary) wins, as for a value, when the band is in the canonical unit
  const decimals = (entryOf(r.marker_code) as unknown as { display_decimals?: number } | undefined)?.display_decimals;
  const round = (printed: number | null, converted: number | null): number | null => {
    if (printed === null || converted === null) return null;
    return Number(typeof decimals === 'number' ? roundHalfAway(converted, decimals) : formatDisplay(converted, { printed: String(printed), converted: true }));
  };
  return { low: round(low, n.ref_low_normalised), high: round(high, n.ref_high_normalised) };
}

const DATE = /^\d{4}-\d{2}-\d{2}/;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Design contract S5-A12 rule 8 (STORY-108 AC14): a value can be drawn only when its test (marker), its number and its unit are known. The one rule for the chart and for every sentence
 *  that says a value is, or will be, in Trends. The date is a matter of the report and the status a matter of the person checking: `buildSeries` asks for both on top of this. */
export function canBeDrawn<T extends { marker_code: string | null; value_normalised: number | null; unit_normalised: string | null }>(v: T): v is T & { marker_code: string; value_normalised: number; unit_normalised: string } {
  return !!v.marker_code && finite(v.value_normalised) && !!v.unit_normalised;
}

/**
 * One series per marker, in order of first appearance. Only `auto_accepted` and `confirmed` rows are drawn, whatever the caller passed in; a row without a marker, value,
 * unit or date is left out. Points are ordered by date then id; values of one day all stay. Never throws; the rows are not changed.
 * `onCode` receives registered log codes (an unknown printed flag), never a value.
 */
export function buildSeries(rows: readonly ChartRow[], onCode?: (code: string) => void): Series[] {
  const byMarker = new Map<string, Point[]>();
  for (const r of rows) {
    if (r.verification_status !== 'confirmed' && r.verification_status !== 'auto_accepted') continue;
    if (!canBeDrawn(r) || !r.taken_on || !DATE.test(r.taken_on)) continue;
    // ref_low and ref_high are stored as printed, in unit_original. The status compares the printed value with the printed bounds (one unit); the band is converted
    // to the unit of the point with the dictionary, and is left out when that cannot be done: units are never mixed.
    const printed = r.value_original !== null && isPlainNumber(r.value_original.trim()) ? Number(r.value_original) : null;
    const rawLow = finite(r.ref_low) ? r.ref_low : null;
    const rawHigh = finite(r.ref_high) ? r.ref_high : null;
    const status = statusOf({ flag: r.flag, value: printed, refLow: rawLow, refHigh: rawHigh, refText: r.ref_range_text }, onCode);
    const verified = r.verification_status === 'confirmed';
    const band = bandOf(r, rawLow, rawHigh);
    const point: Point = {
      id: r.id, date: r.taken_on.slice(0, 10), value: r.value_normalised, unit: r.unit_normalised, band,
      status, mark: STATUS_MARKS[status], shape: verified ? SHAPE_CONFIRMED : SHAPE_UNVERIFIED, verified, sourceDeleted: r.source_deleted === true,
    };
    const list = byMarker.get(r.marker_code);
    // all points of a series share one unit (the first seen): a point in another unit is dropped, never plotted on the same axis
    if (list) { if (list[0]!.unit === point.unit) list.push(point); } else byMarker.set(r.marker_code, [point]);
  }
  return [...byMarker.entries()].map(([markerCode, points]) => {
    points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const legend: LegendEntry[] = [];
    if (points.some((p) => p.verified)) legend.push(LEGEND.confirmed);
    if (points.some((p) => !p.verified)) legend.push(LEGEND.unverified);
    if (points.some((p) => p.sourceDeleted)) legend.push(LEGEND.source_deleted);
    return { markerCode, unit: points[0]!.unit, points, legend };
  });
}
