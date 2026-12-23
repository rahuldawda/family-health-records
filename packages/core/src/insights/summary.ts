// S5-B8 (STORY-028 AC-1 to AC-4, AC-7): chart rows -> the Home summary. Pure: rows in, cards out, no I/O, nothing logged.
// Status, display unit and rounding are S5-B6's (series.ts, display-unit.ts, status.ts), used as they are. No marker code is typed here: "Latest results" follows the
// `keyMarkers` the caller passes (read from summary-config.json by the app); "Out of range" covers every numeric core-tier dictionary entry (a derived set).
import { dictEntries, foldUnit, isPlainNumber } from '../extraction/units.ts';
import config from './summary-config.json' with { type: 'json' };
import { displayValue, displayUnitOf } from './display-unit.ts';
import { buildSeries, type ChartRow } from './series.ts';
import { printedStatus } from './printed-status.ts';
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
  /** The number shown (the display unit's), and its text as rounded for reading (S5-B6's rule). */
  value: number;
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
  /** Set when Trends can draw none of this test's values (no stored number or unit): the card is then plain text, never a way to an empty trend. */
  noTrend?: true;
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
  /** Pending values (they are never shown as results). */
  waiting: number;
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
function difference(latestText: string, previousText: string): { amount: string; sign: -1 | 0 | 1 } | null {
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
 * Each test's newest day with a judged value (High, Low or In range), drawable or not. A newer value that was not judged ("No range on report") does not end an older High or
 * Low, and within one day any High or Low counts: a row id never decides between two values of one day.
 */
function judgedDays(values: readonly ChartRow[]): Map<string, { day: string; flagged: boolean }> {
  const out = new Map<string, { day: string; flagged: boolean }>();
  for (const row of values) {
    if (!row.marker_code || !isChecked(row) || !dated(row)) continue;
    const status = statusAndBand(row).status;
    if (status === 'no_range') continue;
    const day = row.taken_on!.slice(0, 10);
    const flagged = status === 'high' || status === 'low';
    const held = out.get(row.marker_code);
    if (!held || day > held.day) out.set(row.marker_code, { day, flagged });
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

interface Prepared { row: ChartRow; date: string; shown: ReturnType<typeof displayValue>; number: number }

function prepare(row: ChartRow): Prepared | null {
  if (!row.marker_code || !outOfRangeCodes.has(row.marker_code)) return null;
  if (row.verification_status !== 'confirmed' && row.verification_status !== 'auto_accepted') return null;
  if (!row.taken_on || !DATE.test(row.taken_on)) return null;
  const shown = displayValue(row);
  const n = Number(shown.text);
  if (shown.text.trim() === '' || !Number.isFinite(n)) return null;
  return { row, date: row.taken_on.slice(0, 10), shown, number: shown.value ?? n };
}

function statusAndBand(row: ChartRow, onCode?: (code: string) => void): { status: Status; low: number | null; high: number | null; unit: string | null } {
  const p = buildSeries([row], onCode)[0]?.points[0];
  if (p) return { status: p.status, low: p.band?.low ?? null, high: p.band?.high ?? null, unit: p.unit };
  // no stored normalised value: the report's own flag and range decide, in the printed unit
  const refLow = finite(row.ref_low) ? row.ref_low : null; const refHigh = finite(row.ref_high) ? row.ref_high : null;
  return { status: printedStatus({ flag: row.flag, valueOriginal: row.value_original, refLow, refHigh, refText: row.ref_range_text }, onCode), low: null, high: null, unit: null };
}

function cardOf(code: string, every: Prepared[], list: Prepared[], onCode?: (code: string) => void): SummaryCard {
  const latest = list[list.length - 1]!;
  const previous = list.length > 1 ? list[list.length - 2]! : null;
  const { row, shown } = latest;
  const sb = statusAndBand(row, onCode);
  const display = displayUnitOf(code);
  // the band is given only in the unit it is in (series.ts); against another display unit no range line is drawn
  const sameUnit = sb.unit !== null && display !== null && foldUnit(sb.unit) === foldUnit(display);
  let change: SummaryChange | null;
  if (!previous) change = { kind: 'first' };
  else if (shown.value === null || previous.shown.value === null || foldUnit(shown.unit) !== foldUnit(previous.shown.unit)) change = null;
  else {
    const d = difference(shown.text, previous.shown.text);
    change = !d ? null : d.sign === 0 ? { kind: 'same', since: previous.date } : { kind: d.sign > 0 ? 'up' : 'down', amount: d.amount, unit: shown.unit, since: previous.date };
  }
  const hasPrinted = finite(row.ref_low) || finite(row.ref_high);
  return {
    code, name: names.get(code) ?? code, value: latest.number, valueText: shown.text, unit: shown.unit,
    reportedValue: shown.converted ? Number(shown.reported.text) : null, reportedUnit: shown.converted ? shown.reported.unit : null, reportedText: shown.converted ? shown.reported.text : null,
    status: sb.status, unverified: row.verification_status === 'auto_accepted', sourceDeleted: row.source_deleted === true, date: latest.date,
    low: sameUnit ? sb.low : null, high: sameUnit ? sb.high : null,
    printedRange: shown.converted && hasPrinted && row.unit_original ? { low: finite(row.ref_low) ? row.ref_low : null, high: finite(row.ref_high) ? row.ref_high : null, unit: row.unit_original } : null,
    change,
    ...(every.some((p) => buildSeries([p.row]).length > 0) ? {} : { noTrend: true as const }),
  };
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
      if (row.source_deleted || (dated(row) && row.marker_code && judged.get(row.marker_code)?.day !== row.taken_on!.slice(0, 10))) continue;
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
    // a newer judged value that cannot be drawn ("<50", or a High one, counted as not shown) ends an older High or Low: no card says it any more
    if ((card.status === 'high' || card.status === 'low') && day && day.day > card.date) continue;
    cards.set(code, card);
  }
  const all = [...cards.values()];
  const outAll = all.filter((c) => c.status === 'high' || c.status === 'low')
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (order.get(a.code) ?? 0) - (order.get(b.code) ?? 0)));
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
    waiting: waiting + (o.pendingElsewhere ?? 0), hasKeyValues: all.length > 0, checked, notShownFlagged,
  };
}
