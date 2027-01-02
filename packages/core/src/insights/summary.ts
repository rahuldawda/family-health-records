// S5-B8 (STORY-028 AC-1 to AC-4, AC-7): chart rows -> the Home summary. Pure: rows in, cards out, no I/O, nothing logged.
// Status, display unit and rounding are S5-B6's (series.ts, display-unit.ts, status.ts), used as they are. No marker code is typed here: "Latest results" follows the
// `keyMarkers` the caller passes (read from summary-config.json by the app); "Out of range" covers every numeric core-tier dictionary entry (a derived set).
import { ungrouped } from '../extraction/parse.ts';
import { dictEntries, foldUnit, isPlainNumber } from '../extraction/units.ts';
import config from './summary-config.json' with { type: 'json' };
import { displayValue, displayUnitOf } from './display-unit.ts';
import { buildSeries, newestOf, type ChartRow } from './series.ts';
import { ownNameOf, trendKeyOf } from './own-tests.ts';
import { printedStatus, printedValue, unreadRange, type UnreadRange } from './printed-status.ts';
import type { RangeLineRow } from './range-line.ts';
import type { Status } from './status.ts';

export type ChartValue = ChartRow;
export type SummaryChange =
  | { kind: 'first' }
  | { kind: 'same'; since: string }
  | { kind: 'up' | 'down'; amount: string; unit: string; since: string };

export interface SummaryCard {
  code: string;
  /** The dictionary's plain name ("LDL cholesterol"). */
  name: string;
  /** The number shown (the display unit's), and its text as rounded for reading (S5-B6's rule). A signed result has a text ("<50") and no number: it is never computed with. */
  value: number | null;
  valueText: string;
  unit: string;
  /** The report's own number and unit when its unit differed from the display unit (STORY-094 AC2), else null. */
  reportedValue: number | null;
  reportedUnit: string | null;
  reportedText: string | null;
  status: Status;
  unverified: boolean;
  sourceDeleted: boolean;
  /** 'YYYY-MM-DD' */
  date: string;
  /** The report's range in the unit shown (null when it cannot be given in that unit). */
  low: number | null;
  high: number | null;
  /** When the value was converted: the range as the report printed it, in the printed unit. */
  printedRange: { low: number | null; high: number | null; unit: string } | null;
  /** Null when the latest and the previous value have no common unit (no change line at all). */
  change: SummaryChange | null;
  /** Set when the value is printed with a sign: `unit` is the printed unit, and `low` and `high` are the printed bounds. */
  signed?: true;
  /** A signed result whose report printed a range in words only (no stored bound): that text. */
  rangeText?: string;
  /** Set when the report prints a range that decides nothing (`unreadRange`): no status is shown or spoken, these words are. `status` stays 'no_range' (the lists use it). */
  unread?: UnreadRange;
  /** The report's range in words, as printed: the range line is drawn only when it agrees with the stored bounds. */
  refText?: string;
  /** A High or Low that stays because nothing newer is judged: the newer result, which the card says (SIGNED-VALUES.md section 5). */
  newer?: { valueText: string; unit: string; date: string; status: Status; signed?: true; unread?: UnreadRange };
  /** Set when Trends can draw none of this test's values (no stored number or unit): the card is then plain text, never a way to an empty trend. */
  noTrend?: true;
  /** Where the shown value was read (STORY-028 AC-8, "See on report"). Absent when its report was deleted or it has none. */
  source?: SummarySource;
}
export interface SummarySource {
  valueId: string;
  documentId: string;
  pageNo: number | null;
}

export interface SummaryOptions {
  keyMarkers: readonly string[];
  caps: { out: number; latest: number };
  /** Pending values the caller counted elsewhere (chart_values never returns them); added to `waiting`. */
  pendingElsewhere?: number;
}
export interface Summary {
  /** At most `caps.out` cards, newest date first, dictionary order on one day. */
  out: SummaryCard[];
  outAll: SummaryCard[];
  outHidden: number;
  /** At most `caps.latest` cards, in the order of `keyMarkers`. */
  latest: SummaryCard[];
  latestAll: SummaryCard[];
  latestHidden: number;
  /** Every card, in report order: the newest report first, then by page, then in the dictionary's order (STORY-133, `homeGroups`). `buildSummary` always sets it. */
  all?: SummaryCard[];
  /** Pending values (they are never shown as results). */
  waiting: number;
  /** How many "Latest results" tests have an unclear newest result: with nothing High or Low, Home must not sound like an all-clear. */
  unclear: number;
  /** True when the person has at least one checked value of a numeric core marker (any, not only a key marker). */
  hasKeyValues: boolean;
  /** Checked values, drawn or not, whose report is still there. */
  checked: number;
  /** Checked High or Low values that no card can stand for (no date, no plain number, not a numeric core marker): Home says how many, never silently.
   *  A dated one counts only on its test's newest judged day (`judgedDays`); undated ones cannot be ordered, so each counts. A value whose report was deleted never does. */
  notShownFlagged: number;
}

/** The one config value (summary-config.json): the ordered key codes and the two caps. */
export const summaryConfig: { keyMarkers: readonly string[]; caps: { out: number; latest: number } } = { keyMarkers: config.keyMarkers, caps: config.caps };

type Entry = { code: string; name: string; tier?: string; value_type: string };
const entries = dictEntries as unknown as Entry[];
const order = new Map(entries.map((e, i) => [e.code, i] as const));
const names = new Map(entries.map((e) => [e.code, e.name] as const));
/** Every numeric core-tier dictionary entry: the "Out of range" set (derived, not a second list). */
export const outOfRangeCodes: ReadonlySet<string> = new Set(entries.filter((e) => e.tier === 'core' && e.value_type === 'numeric').map((e) => e.code));

const DATE = /^\d{4}-\d{2}-\d{2}/;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

// ---- decimal arithmetic on printed texts: no binary float artefact (7.2 - 6.9 is 0.3) ----
const decimalsIn = (s: string): number => { const d = s.indexOf('.'); return d < 0 ? 0 : s.length - d - 1; };
const scaled = (s: string, decimals: number): bigint => {
  const neg = s.startsWith('-');
  const body = s.replace(/^[+-]/, '');
  const [i = '0', f = ''] = body.split('.');
  const n = BigInt(i + f.padEnd(decimals, '0'));
  return neg ? -n : n;
};
/** latest - previous as a decimal string with the larger number of decimals of the two texts (never negative: the sign is the direction). */
function difference(latestPrinted: string, previousPrinted: string): { amount: string; sign: -1 | 0 | 1 } | null {
  const latestText = ungrouped(latestPrinted); const previousText = ungrouped(previousPrinted);
  if (!isPlainNumber(latestText) || !isPlainNumber(previousText)) return null;
  const dec = Math.max(decimalsIn(latestText), decimalsIn(previousText));
  const d = scaled(latestText, dec) - scaled(previousText, dec);
  const abs = d < 0n ? -d : d;
  const t = abs.toString().padStart(dec + 1, '0');
  const amount = dec > 0 ? `${t.slice(0, -dec)}.${t.slice(-dec)}` : t;
  return { amount, sign: d === 0n ? 0 : d > 0n ? 1 : -1 };
}

const isChecked = (row: ChartRow): boolean => row.verification_status === 'confirmed' || row.verification_status === 'auto_accepted';
const dated = (row: ChartRow): boolean => !!row.taken_on && DATE.test(row.taken_on);
/**
 * Each test's newest day with a judged value (High, Low or In range), drawable or not. A newer value that was not judged ("No range on report", or "unclear") does not end an older High or
 * Low, and within one day any High or Low counts: a row id never decides between two values of one day.
 */
function judgedDays(values: readonly ChartRow[]): Map<string, { day: string; flagged: boolean }> {
  const out = new Map<string, { day: string; flagged: boolean }>();
  for (const row of values) {
    const key = trendKeyOf(row);
    if (!key || !isChecked(row) || !dated(row)) continue;
    const status = statusAndBand(row).status;
    if (status === 'no_range' || status === 'unclear') continue;
    const day = row.taken_on!.slice(0, 10);
    const flagged = status === 'high' || status === 'low';
    const held = out.get(key);
    if (!held || day > held.day) out.set(key, { day, flagged });
    else if (day === held.day && flagged) held.flagged = true;
  }
  return out;
}

/** The values of one test up to the one its card shows: the High or Low of the newest judged day when that day has one (later values that were not judged stay off Home), else all of them. */
function upToShown(list: Prepared[], judged: { day: string; flagged: boolean } | undefined): Prepared[] {
  if (!judged?.flagged) return list;
  for (let i = list.length - 1; i >= 0; i--) {
    const x = list[i]!;
    if (x.date !== judged.day) continue;
    const status = statusAndBand(x.row).status;
    if (status === 'high' || status === 'low') return [...list.slice(0, i), ...list.slice(i + 1).filter((y) => y.date === judged.day), x];
  }
  return list;
}

/** An empty Trends tab: values it cannot draw, reports with nothing read, or no reports. A value whose report was deleted is not one to point at. */
export const trendsEmptyKind = (rows: readonly ChartRow[], reports: number): 'not_shown' | 'read' | 'none' =>
  rows.some((r) => isChecked(r) && !r.source_deleted) ? 'not_shown' : reports > 0 ? 'read' : 'none';

interface Prepared { row: ChartRow; date: string; shown: ReturnType<typeof displayValue>; number: number | null; signed: boolean }

function prepare(row: ChartRow, anyMarker = false): Prepared | null {
  // an own test (STORY-125) has no card on Home; a list row of Trends is read with `anyMarker`
  if (anyMarker ? trendKeyOf(row) === null : !row.marker_code || !outOfRangeCodes.has(row.marker_code)) return null;
  if (row.verification_status !== 'confirmed' && row.verification_status !== 'auto_accepted') return null;
  if (!row.taken_on || !DATE.test(row.taken_on)) return null;
  if (printedValue(row.value_original)?.bound) {
    // as printed: the series' own text and unit, never the normalised number
    const s = buildSeries([row])[0]!.signed![0]!;
    const reported = { text: s.text, unit: s.unit };
    return { row, date: s.date, shown: { value: null, text: s.text, unit: s.unit, reported, converted: false, review: false }, number: null, signed: true };
  }
  const shown = displayValue(row);
  const n = Number(ungrouped(shown.text.trim()));
  if (shown.text.trim() === '' || !Number.isFinite(n)) return null;
  return { row, date: row.taken_on.slice(0, 10), shown, number: shown.value ?? n, signed: false };
}

function statusAndBand(row: ChartRow, onCode?: (code: string) => void): { status: Status; low: number | null; high: number | null; unit: string | null } {
  const series = buildSeries([row], onCode)[0];
  const signed = series?.signed?.[0];
  if (signed) return { status: signed.status, low: signed.refLow, high: signed.refHigh, unit: signed.unit };
  const p = series?.points[0];
  if (p) return { status: p.status, low: p.band?.low ?? null, high: p.band?.high ?? null, unit: p.unit };
  // no stored normalised value: the report's own flag and range decide, in the printed unit
  const refLow = finite(row.ref_low) ? row.ref_low : null; const refHigh = finite(row.ref_high) ? row.ref_high : null;
  return { status: printedStatus({ flag: row.flag, valueOriginal: row.value_original, refLow, refHigh, refText: row.ref_range_text, unit: row.unit_original }, onCode), low: null, high: null, unit: null };
}

function unreadOf(status: Status, p: Prepared): { unread?: UnreadRange } {
  const words = unreadRange(status, p.row.ref_range_text);
  return words ? { unread: { words, converted: p.shown.converted } } : {};
}

/** Behind a High or Low that stays: the newest result of the test, when its date is later than the card's. */
function newerThan(status: Status, date: string, every: Prepared[]): Pick<SummaryCard, 'newer'> {
  if (status !== 'high' && status !== 'low') return {};
  const last = every[every.length - 1]!.date;
  if (last <= date) return {};
  const x = newestOf(every.filter((p) => p.date === last).map((p) => ({ p, date: p.date, id: p.row.id, status: statusAndBand(p.row).status })))!;
  return { newer: { valueText: x.p.shown.text, unit: x.p.shown.unit, date: x.date, status: x.status, ...(x.p.signed ? { signed: true as const } : {}), ...unreadOf(x.status, x.p) } };
}

function cardOf(code: string, every: Prepared[], list: Prepared[], onCode?: (code: string) => void): SummaryCard {
  const latest = list[list.length - 1]!;
  const previous = list.length > 1 ? list[list.length - 2]! : null;
  const { row, shown } = latest;
  const sb = statusAndBand(row, onCode);
  const own = ownNameOf(row);
  const display = own === null ? displayUnitOf(code) : shown.unit;
  // the band is given only in the unit it is in (series.ts); against another display unit no range line is drawn
  // a signed result is shown in its printed unit, and so is its range
  const sameUnit = latest.signed || (sb.unit !== null && display !== null && foldUnit(sb.unit) === foldUnit(display));
  let change: SummaryChange | null;
  // "First result" only when the test has one result, signed ones counted; no change line from or to a signed result, and no reaching back past it
  if (!previous) change = every.length === 1 ? { kind: 'first' } : null;
  else if (latest.signed || previous.signed || shown.value === null || previous.shown.value === null || foldUnit(shown.unit) !== foldUnit(previous.shown.unit)) change = null;
  else {
    const d = difference(shown.text, previous.shown.text);
    change = !d ? null : d.sign === 0 ? { kind: 'same', since: previous.date } : { kind: d.sign > 0 ? 'up' : 'down', amount: d.amount, unit: shown.unit, since: previous.date };
  }
  const hasPrinted = finite(row.ref_low) || finite(row.ref_high);
  return {
    code, name: own ?? names.get(code) ?? code, value: latest.number, valueText: shown.text, unit: shown.unit,
    reportedValue: shown.converted ? Number(ungrouped(shown.reported.text.trim())) : null, reportedUnit: shown.converted ? shown.reported.unit : null, reportedText: shown.converted ? shown.reported.text : null,
    status: sb.status, unverified: row.verification_status === 'auto_accepted', sourceDeleted: row.source_deleted === true, date: latest.date,
    low: sameUnit ? sb.low : null, high: sameUnit ? sb.high : null,
    printedRange: shown.converted && hasPrinted && row.unit_original ? { low: finite(row.ref_low) ? row.ref_low : null, high: finite(row.ref_high) ? row.ref_high : null, unit: row.unit_original } : null,
    change,
    ...(latest.signed ? { signed: true as const } : {}),
    ...(row.source_deleted !== true && row.document_id ? { source: { valueId: row.id, documentId: row.document_id, pageNo: row.page_no } } : {}),
    ...(latest.signed && sb.low === null && sb.high === null && row.ref_range_text?.trim() ? { rangeText: row.ref_range_text.trim() } : {}),
    ...(row.ref_range_text?.trim() ? { refText: row.ref_range_text.trim() } : {}),
    ...unreadOf(sb.status, latest),
    ...newerThan(sb.status, latest.date, every),
    ...(every.some((p) => buildSeries([p.row]).length > 0) ? {} : { noTrend: true as const }),
  };
}

/** One row read on its own (a Trends list row, the "Read as" card): the words and the line of its printed range are the ones Home would use. Null when it has no result to show. */
export function cardForRow(row: ChartRow): SummaryCard | null {
  const p = prepare(row, true);
  return p ? cardOf(row.marker_code ?? buildSeries([row])[0]?.markerCode ?? '', [p], [p]) : null;
}

/** What the range line is drawn from. A converted value is placed with the printed number against the printed range (nothing rounded), and the limits written under it are the card's own; a signed result has no line. */
export function lineRowOf(card: SummaryCard): RangeLineRow | null {
  if (card.signed) return null;
  const refText = card.refText ?? null;
  if (card.reportedText !== null) {
    const r = card.printedRange;
    return r && card.reportedUnit !== null ? { valueText: card.reportedText, unit: card.reportedUnit, low: r.low, high: r.high, rangeUnit: r.unit, refText, status: card.status, shownLimits: { low: card.low, high: card.high } } : null;
  }
  return { valueText: card.valueText, unit: card.unit, low: card.low, high: card.high, rangeUnit: card.unit, refText, status: card.status };
}

/**
 * The summary of one person's chart rows. Only `confirmed` and `auto_accepted` rows make cards; `pending` rows are counted in `waiting`, `rejected` ones are ignored.
 * A card shows the newest value by date of report (one day: the later id), except that a High or Low stays, with its own date, until a newer value is judged (`judgedDays`).
 * Its status is its own report's, never the history's. A test is in exactly one section.
 * A configured code that is not a numeric core dictionary entry is ignored. Never throws. `onCode` receives registered log codes (an unknown printed flag), never a value.
 */
export function buildSummary(values: readonly ChartRow[], o: SummaryOptions, onCode?: (code: string) => void): Summary {
  const byMarker = new Map<string, Prepared[]>();
  let waiting = 0;
  let checked = 0;
  let notShownFlagged = 0;
  const judged = judgedDays(values);
  for (const row of values) {
    if (row.verification_status === 'pending') { waiting++; continue; }
    if (!isChecked(row)) continue;
    if (!row.source_deleted) checked++;
    const p = prepare(row);
    if (!p) {
      if (row.source_deleted || (dated(row) && trendKeyOf(row) !== null && judged.get(trendKeyOf(row)!)?.day !== row.taken_on!.slice(0, 10))) continue;
      const status = statusAndBand(row, onCode).status;
      if (status === 'high' || status === 'low') notShownFlagged++;
      continue;
    }
    const list = byMarker.get(row.marker_code!);
    if (list) list.push(p); else byMarker.set(row.marker_code!, [p]);
  }
  const cards = new Map<string, SummaryCard>();
  for (const [code, list] of byMarker) {
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0));
    const day = judged.get(code);
    const card = cardOf(code, list, upToShown(list, day), onCode);
    // a newer judged value that no card can show (words with a printed H, say) ends an older High or Low: no card says it any more
    if ((card.status === 'high' || card.status === 'low') && day && day.day > card.date) continue;
    cards.set(code, card);
  }
  const all = [...cards.values()];
  const outAll = all.filter((c) => c.status === 'high' || c.status === 'low')
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (order.get(a.code) ?? 0) - (order.get(b.code) ?? 0)));
  const page = (c: SummaryCard) => c.source?.pageNo ?? Number.MAX_SAFE_INTEGER;
  const byReport = [...all].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : page(a) - page(b) || (order.get(a.code) ?? 0) - (order.get(b.code) ?? 0)));
  const seen = new Set<string>();
  const latestAll: SummaryCard[] = [];
  for (const code of o.keyMarkers) {
    const c = cards.get(code);
    if (!c || seen.has(code) || c.status === 'high' || c.status === 'low') continue;
    seen.add(code); latestAll.push(c);
  }
  return {
    out: outAll.slice(0, o.caps.out), outAll, outHidden: Math.max(0, outAll.length - o.caps.out),
    latest: latestAll.slice(0, o.caps.latest), latestAll, latestHidden: Math.max(0, latestAll.length - o.caps.latest),
    all: byReport,
    unclear: latestAll.filter((c) => c.status === 'unclear').length,
    waiting: waiting + (o.pendingElsewhere ?? 0), hasKeyValues: all.length > 0, checked, notShownFlagged,
  };
}
