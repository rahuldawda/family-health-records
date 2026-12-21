// S5-B6 (STORY-026, STORY-016 AC-8, STORY-083 AC8): chart rows -> series, ready to draw (drawing is S5-B7). Pure: rows in, series out, no I/O, nothing logged.
// The value and unit of a point are the stored normalised ones (S5-A1: mg/dL where the dictionary lists it), so one marker is on one axis whatever the reports printed.
// Each point carries its own report's band, its range status, and marks (icon, word key and colour role; a shape for confirmed or unverified); never averaged or merged.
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
export interface LegendEntry { kind: 'confirmed' | 'unverified' | 'source_deleted'; shape: string; wordKey: string }
export interface Series { markerCode: string; unit: string; points: Point[]; legend: LegendEntry[] }

const LEGEND: Record<LegendEntry['kind'], LegendEntry> = {
  confirmed: { kind: 'confirmed', shape: SHAPE_CONFIRMED, wordKey: 'chart.confirmed' },
  unverified: { kind: 'unverified', shape: SHAPE_UNVERIFIED, wordKey: 'status.unverified' },
  source_deleted: { kind: 'source_deleted', shape: SHAPE_SOURCE_DELETED, wordKey: 'status.sourceDeleted' },
};

const DATE = /^\d{4}-\d{2}-\d{2}/;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/**
 * One series per marker, in order of first appearance. Only `auto_accepted` and `confirmed` rows are drawn, whatever the caller passed in; a row without a marker, value,
 * unit or date is left out. Points are ordered by date then id; values of one day all stay. Never throws; the rows are not changed.
 * `onCode` receives registered log codes (an unknown printed flag), never a value.
 */
export function buildSeries(rows: readonly ChartRow[], onCode?: (code: string) => void): Series[] {
  const byMarker = new Map<string, Point[]>();
  for (const r of rows) {
    if (r.verification_status !== 'confirmed' && r.verification_status !== 'auto_accepted') continue;
    if (!r.marker_code || !finite(r.value_normalised) || !r.unit_normalised || !r.taken_on || !DATE.test(r.taken_on)) continue;
    const status = statusOf({ flag: r.flag, value: r.value_normalised, refLow: finite(r.ref_low) ? r.ref_low : null, refHigh: finite(r.ref_high) ? r.ref_high : null }, onCode);
    const verified = r.verification_status === 'confirmed';
    const low = finite(r.ref_low) ? r.ref_low : null;
    const high = finite(r.ref_high) ? r.ref_high : null;
    const point: Point = {
      id: r.id, date: r.taken_on.slice(0, 10), value: r.value_normalised, unit: r.unit_normalised, band: low === null && high === null ? null : { low, high },
      status, mark: STATUS_MARKS[status], shape: verified ? SHAPE_CONFIRMED : SHAPE_UNVERIFIED, verified, sourceDeleted: r.source_deleted === true,
    };
    const list = byMarker.get(r.marker_code);
    if (list) list.push(point); else byMarker.set(r.marker_code, [point]);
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
