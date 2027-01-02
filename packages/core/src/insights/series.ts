// S5-B6 (STORY-026, STORY-016 AC-8, STORY-083 AC8): chart rows -> series, ready to draw (drawing is S5-B7). Pure: rows in, series out, no I/O, nothing logged.
// The value and unit of a point are the stored normalised ones (S5-A1: mg/dL where the dictionary lists it), so one marker is on one axis whatever the reports printed.
// Each point carries its own report's band, its range status, and marks (icon, word key and colour role; a shape for confirmed or unverified); never averaged or merged.
import { displayValue, formatDisplay, roundHalfAway } from './display-unit.ts';
import { entryOf, foldUnit, normaliseValue } from '../extraction/units.ts';
import { ownKeyOf, ownNameOf, trendKeyOf } from './own-tests.ts';
import { limitWord, statusOf, type LimitWord, type Status } from './status.ts';
import { printedValue, shownValue, unreadRange, type UnreadRange } from './printed-status.ts';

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
  /** STORY-125: the test as printed, when the dictionary has none (`rpc/own_test_names`, joined by id). Not a column of chart_values. */
  own_test_name?: string | null;
  /** The sample the paper names at the row (extraction/sample.ts), read with the name. */
  printed_sample?: string | null;
}
export const CHART_COLUMNS: readonly string[] = [
  'id', 'profile_id', 'document_id', 'page_no', 'marker_code', 'value_normalised', 'unit_normalised', 'value_original', 'unit_original',
  'ref_low', 'ref_high', 'ref_range_text', 'flag', 'taken_on', 'verification_status', 'source_deleted',
];

export interface StatusMark { icon: string; wordKey: string; colorRole: string }
/** Five states, five icons, five words (and a colour role each). Same names as packages/ui/src/range-status.ts (contract S5-B6). */
export const STATUS_MARKS: Record<Status, StatusMark> = {
  high: { icon: 'arrow_upward', wordKey: 'status.high', colorRole: 'statusHigh' },
  low: { icon: 'arrow_downward', wordKey: 'status.low', colorRole: 'statusLow' },
  in_range: { icon: 'check_circle', wordKey: 'status.inRange', colorRole: 'statusInRange' },
  no_range: { icon: 'remove', wordKey: 'status.noRange', colorRole: 'statusNoRange' },
  unclear: { icon: 'help_outline', wordKey: 'status.unclear', colorRole: 'statusNoRange' },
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
  /** How a band with one limit is said, where the number itself is inside ("up to 100", "40 or over"); absent: "under" and "over". */
  limit?: LimitWord;
  status: Status;
  mark: StatusMark;
  shape: string;
  verified: boolean;
  sourceDeleted: boolean;
  /** Set when the report prints a range that decides nothing (`unreadRange`): no status is shown or spoken, these words are. `status` stays 'no_range' (the drawing). */
  unread?: UnreadRange;
}
export interface LegendEntry { kind: 'confirmed' | 'unverified' | 'source_deleted'; shape: string; /** The confirmed entry has no word: solid is the plain case (TL decision, 22 Dec 2026). */ wordKey?: string }
/** A result printed with a sign and a number ("<50", ">= 100"): listed, counted and possibly the newest, never plotted and never computed with (SIGNED-VALUES.md). */
export interface SignedResult {
  /** STORY-114: the value was corrected after it was in the chart. */
  corrected?: boolean;
  id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  /** The sign and number as printed; a printed space between them is a no-break space, so the two never part. */
  text: string;
  /** The unit as printed ('' when none). Never converted. */
  unit: string;
  status: Status;
  mark: StatusMark;
  verified: boolean;
  sourceDeleted: boolean;
  /** The range of its own report, in the printed unit. */
  refLow: number | null;
  refHigh: number | null;
  refText: string | null;
}
/** Anything of one test that is listed: a drawn point or a signed result. */
export type Result = Point | SignedResult;
export interface Series {
  /** The dictionary's code; for an own test (STORY-125) `own:<id of its earliest value>`. Say it with `seriesName`, find it with `findSeries`. */
  markerCode: string;
  /** The name of an own test, as its newest report prints it. */
  ownName?: string;
  /** The unit of the points; with none, the printed unit of the newest signed result. */
  unit: string;
  points: Point[];
  /** Always set by `buildSeries`; read it with `signedOf`. */
  signed?: SignedResult[];
  legend: LegendEntry[];
}
export const isSigned = (r: Result): r is SignedResult => 'text' in r;
export const signedOf = (s: Series): SignedResult[] => s.signed ?? [];
const byDateThenId = (a: { date: string; id: string }, b: { date: string; id: string }): number => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** Every result of a test, drawn and signed together, by date of report then id. */
export const resultsOf = (s: Series): Result[] => [...s.points, ...signedOf(s)].sort(byDateThenId);
const flagged = (status: Status): boolean => status === 'high' || status === 'low';
/** The newest result by date of report. On one day a High or Low is chosen first, else the later id: a row id never drops a High or Low. */
export function newestOf<T extends { date: string; id: string; status: Status }>(list: readonly T[]): T | undefined {
  let best: T | undefined;
  for (const r of list) {
    if (!best || r.date > best.date) best = r;
    else if (r.date === best.date && (flagged(r.status) === flagged(best.status) ? r.id > best.id : flagged(r.status))) best = r;
  }
  return best;
}
/** The newest result of a test; a series always holds at least one. */
export const latestOf = (s: Series): Result => newestOf(resultsOf(s))!;

const LEGEND: Record<LegendEntry['kind'], LegendEntry> = {
  confirmed: { kind: 'confirmed', shape: SHAPE_CONFIRMED },
  unverified: { kind: 'unverified', shape: SHAPE_UNVERIFIED, wordKey: 'status.unverified' },
  source_deleted: { kind: 'source_deleted', shape: SHAPE_SOURCE_DELETED, wordKey: 'status.sourceDeleted' },
};

/** The printed bounds in the unit of the point (unit_normalised). Same unit printed: as printed. Another unit: the dictionary's conversion, rounded as the value is. Unknown unit or marker: null (the printed range text stays on the row). */
export function bandOf(r: ChartRow, low: number | null, high: number | null): Point['band'] {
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

/** What Trends shows of a value itself (S5-A12 rule 8, SIGNED-VALUES): it needs its test, and then either a sign and a number (listed, not drawn) or what a point needs. The date is asked for on top. */
export function showsInTrends(v: { marker_code: string | null; value_normalised: number | null; unit_normalised: string | null; value_original: string | null; own_test_name?: string | null }): boolean {
  // an own test (STORY-125) may print no unit at all: an empty unit is then an answer, not a missing one
  const own = ownNameOf(v) !== null;
  return (own || !!v.marker_code) && (!!printedValue(v.value_original)?.bound || (own ? finite(v.value_normalised) && v.unit_normalised !== null : canBeDrawn(v)));
}

/**
 * One series per marker, in order of first appearance; an own test is one series per name and unit, so two units are never joined and none is dropped. Only `auto_accepted` and `confirmed` rows are used, whatever the caller passed in; a row without a marker or date is
 * left out. A sign and a number goes to `signed`, whatever normalised number was stored for it; any other row needs a stored value and unit to become a point, else it is
 * left out (a result in words). Both lists are ordered by date then id; values of one day all stay. Never throws; the rows are not changed.
 * `onCode` receives registered log codes (an unknown printed flag), never a value.
 */
export function buildSeries(rows: readonly ChartRow[], onCode?: (code: string) => void): Series[] {
  const byMarker = new Map<string, { points: Point[]; signed: SignedResult[]; names: Map<string, string> }>();
  const of = (code: string) => { let e = byMarker.get(code); if (!e) byMarker.set(code, (e = { points: [], signed: [], names: new Map() })); return e; };
  for (const r of rows) {
    if (r.verification_status !== 'confirmed' && r.verification_status !== 'auto_accepted') continue;
    const key = trendKeyOf(r);
    if (!key || !r.taken_on || !DATE.test(r.taken_on) || !showsInTrends(r)) continue;
    const ownName = ownNameOf(r);
    if (ownName !== null) of(key).names.set(r.id, ownName);
    // a value printed with a sign is listed, not drawn, so it needs no number or unit of its own
    const printed = printedValue(r.value_original);
    // ref_low and ref_high are stored as printed, in unit_original. The status compares the printed value with the printed bounds (one unit); the band is converted
    // to the unit of the point with the dictionary, and is left out when that cannot be done: units are never mixed.
    const rawLow = finite(r.ref_low) ? r.ref_low : null;
    const rawHigh = finite(r.ref_high) ? r.ref_high : null;
    const status = statusOf({ flag: r.flag, value: printed?.value ?? null, bound: printed?.bound ?? null, refLow: rawLow, refHigh: rawHigh, refText: r.ref_range_text, unit: r.unit_original }, onCode);
    const verified = r.verification_status === 'confirmed';
    if (printed?.bound) {
      of(key).signed.push({
        id: r.id, date: r.taken_on.slice(0, 10), text: shownValue(r.value_original!), unit: r.unit_original ?? '', status, mark: STATUS_MARKS[status],
        verified, sourceDeleted: r.source_deleted === true, refLow: rawLow, refHigh: rawHigh, refText: r.ref_range_text,
      });
      continue;
    }
    const band = bandOf(r, rawLow, rawHigh);
    const point: Point = {
      id: r.id, date: r.taken_on.slice(0, 10), value: r.value_normalised!, unit: r.unit_normalised!, band,
      status, mark: STATUS_MARKS[status], shape: verified ? SHAPE_CONFIRMED : SHAPE_UNVERIFIED, verified, sourceDeleted: r.source_deleted === true,
    };
    const limit = band ? limitWord({ refLow: rawLow, refHigh: rawHigh, refText: r.ref_range_text, unit: r.unit_original }) : null;
    if (limit === 'upTo' || limit === 'orOver') point.limit = limit;
    const words = unreadRange(status, r.ref_range_text);
    if (words) point.unread = { words, converted: displayValue(r).converted };
    const list = of(key).points;
    // all points of a series share one unit (the first seen): a point in another unit is dropped, never plotted on the same axis
    // (an own test's units already fold to one: "mg/dl" and "mg/dL" are one trend, each point with the unit its report prints)
    if (ownName !== null || list.length === 0 || list[0]!.unit === point.unit) list.push(point);
  }
  return [...byMarker.entries()].map(([key, { points, signed, names }]) => {
    points.sort(byDateThenId);
    signed.sort(byDateThenId);
    const legend: LegendEntry[] = [];
    if (points.some((p) => p.verified)) legend.push(LEGEND.confirmed);
    if (points.some((p) => !p.verified)) legend.push(LEGEND.unverified);
    if (points.some((p) => p.sourceDeleted)) legend.push(LEGEND.source_deleted);
    const unit = points[0]?.unit ?? signed[signed.length - 1]!.unit;
    if (names.size === 0) return { markerCode: key, unit, points, signed, legend };
    const all = [...points, ...signed].sort(byDateThenId);
    return { markerCode: ownKeyOf(all[0]!.id), ownName: names.get(all[all.length - 1]!.id)!, unit, points, signed, legend };
  });
}
