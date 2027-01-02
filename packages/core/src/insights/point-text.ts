// S5-B7 (STORY-026 AC8, STORY-084 AC3, STORY-094 AC2): the words of a chart, as plain strings. Pure: no I/O, no globals, nothing logged. The marker name, the value text and
// the status word come from the caller (the dictionary, `displayValue`, the catalogue); this file only puts them in order. Both apps and the table view read these same strings,
// so a screen reader gets, point by point, what the chart shows (contract S5-B7 "Point sentence").
import chartConfig from './chart-config.json' with { type: 'json' };
import { unreadWords, type UnreadRange } from './printed-status.ts';
import { limitWord, type LimitWord, type Status } from './status.ts';

/** The fixed words the sentences use. English; the app may pass its catalogue's words instead. */
export interface PointWords {
  high: string; low: string; inRange: string; noRange: string;
  unverified: string; sourceDeleted: string;
  /** STORY-114; English "corrected" when the app passes none. */
  corrected?: string;
  reportRange: string; under: string; over: string; to: string;
  result: string; results: string; latest: string;
  converted: string; printed: string;
  /** "under 2.6 mmol/L as printed" and "about 100 mg/dL" (clinical rule for a converted range, S5-B7 M3). */
  asPrinted: string; about: string;
  /** Results printed with a sign (SIGNED-VALUES.md section 6); the English ones are used when a caller does not pass them. */
  unclear?: string; notDrawn?: string;
  /** "up to 100": a limit that is itself inside the range (English when a caller does not pass it). */
  upTo?: string;
  orUnder?: (value: string) => string; orOver?: (value: string) => string;
}
export const ENGLISH_WORDS: PointWords = {
  high: 'High', low: 'Low', inRange: 'In range', noRange: 'No range on report',
  unverified: 'unverified', sourceDeleted: 'source deleted', corrected: 'corrected',
  reportRange: 'report range', under: 'under', over: 'over', to: 'to',
  result: 'result', results: 'results', latest: 'latest',
  converted: 'converted from the printed', printed: 'the printed',
  asPrinted: 'as printed', about: 'about',
  unclear: "Can't tell if High or Low", notDrawn: 'not on the chart',
  upTo: 'up to', orUnder: (value) => `${value} or under`, orOver: (value) => `${value} or over`,
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
/** '2026-06-14' as "14 Jun 2026". Anything that is not a date is returned unchanged. */
export function dayMonthYear(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return date;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : date;
}

const UNIT_WORDS: Record<string, string> = {
  'mg/dl': 'milligrams per decilitre', 'g/dl': 'grams per decilitre', 'ng/dl': 'nanograms per decilitre', 'ug/dl': 'micrograms per decilitre',
  'mmol/l': 'millimoles per litre', 'ng/ml': 'nanograms per millilitre', 'pg/ml': 'picograms per millilitre', 'uiu/ml': 'micro international units per millilitre',
  'u/l': 'units per litre', 'fl': 'femtolitres', 'pg': 'picograms', '%': 'percent', '/ul': 'per microlitre', 'million/ul': 'million per microlitre',
  'mm/hr': 'millimetres per hour', '/hpf': 'per high power field',
};
/** The unit as words for a screen reader ("mg/dL" as "milligrams per decilitre"); a unit that is not listed is read as written. */
export function unitWords(unit: string): string {
  return UNIT_WORDS[unit.trim().toLowerCase()] ?? unit;
}

const num = (n: number): string => String(n);
/** "under 100", "over 60" or "150 to 199"; with `limit`, "up to 100" or "60 or over"; null when the report printed no range. */
export function rangeText(band: { low: number | null; high: number | null } | null, w: Pick<PointWords, 'under' | 'over' | 'to' | 'upTo' | 'orOver'> = ENGLISH_WORDS, limit?: LimitWord | null): string | null {
  if (!band) return null;
  const { low, high } = band;
  if (low !== null && high !== null) return `${num(low)} ${w.to} ${num(high)}`;
  if (high !== null) return `${limit === 'upTo' ? w.upTo ?? ENGLISH_WORDS.upTo! : w.under} ${num(high)}`;
  if (low !== null) return limit === 'orOver' ? (w.orOver ?? ENGLISH_WORDS.orOver!)(num(low)) : `${w.over} ${num(low)}`;
  return null;
}

export const statusWord = (status: Status, w: Pick<PointWords, 'high' | 'low' | 'inRange' | 'noRange' | 'unclear'> = ENGLISH_WORDS): string =>
  status === 'high' ? w.high : status === 'low' ? w.low : status === 'in_range' ? w.inRange : status === 'unclear' ? w.unclear ?? ENGLISH_WORDS.unclear! : w.noRange;

/**
 * A signed value in words for a screen reader: "<50" is "under 50", ">=50" is "50 or over". With `unit` (already in words) the unit stays beside the number
 * ("under 50 milligrams per decilitre"). A text without a sign is returned as it is, with the unit after it.
 */
export function spokenSigned(text: string, w: Pick<PointWords, 'under' | 'over' | 'orUnder' | 'orOver'> = ENGLISH_WORDS, unit = ''): string {
  const s = text.trim();
  const sign = /^(?:<=|>=|[≤≥<>])/.exec(s)?.[0] ?? '';
  const value = [s.slice(sign.length).trim(), unit].filter((x) => x !== '').join(' ');
  if (sign === '<') return `${w.under} ${value}`;
  if (sign === '>') return `${w.over} ${value}`;
  if (sign === '<=' || sign === '≤') return (w.orUnder ?? ENGLISH_WORDS.orUnder!)(value);
  if (sign === '>=' || sign === '≥') return (w.orOver ?? ENGLISH_WORDS.orOver!)(value);
  return value;
}

/** The report range of a signed result, in the printed unit: from its stored bounds, else its range text as printed; null when the report printed none. */
export function signedRange(r: { refLow: number | null; refHigh: number | null; refText: string | null; unit?: string }, w: Pick<PointWords, 'under' | 'over' | 'to' | 'upTo' | 'orOver'> = ENGLISH_WORDS): string | null {
  return rangeText({ low: r.refLow, high: r.refHigh }, w, limitWord(r)) ?? (r.refText?.trim() || null);
}

/**
 * The row of a signed result, read aloud: "14 Jun 2026, under 50 milligrams per decilitre, In range, report range under 100, not on the chart", then ", unverified" and
 * ", source deleted" when true.
 */
export function signedSentence(r: { date: string; text: string; unit: string; status: Status; refLow: number | null; refHigh: number | null; refText: string | null; verified: boolean; sourceDeleted: boolean; corrected?: boolean }, o: { unitWords?: string; words?: PointWords; markerName?: string } = {}): string {
  const w = o.words ?? ENGLISH_WORDS;
  const range = r.status === 'no_range' ? null : signedRange(r, w);
  const parts = [...(o.markerName ? [o.markerName] : []), dayMonthYear(r.date), spokenSigned(r.text, w, o.unitWords ?? unitWords(r.unit)), statusWord(r.status, w)];
  if (range) parts.push(`${w.reportRange} ${range}`);
  parts.push(w.notDrawn ?? ENGLISH_WORDS.notDrawn!);
  if (!r.verified) parts.push(w.unverified);
  if (r.sourceDeleted) parts.push(w.sourceDeleted);
  if (r.corrected) parts.push(w.corrected ?? 'corrected');
  return parts.join(', ');
}

export interface SentencePoint {
  date: string; value: number; unit: string; status: Status;
  band: { low: number | null; high: number | null } | null;
  limit?: LimitWord;
  verified: boolean; sourceDeleted: boolean;
  /** STORY-114: the value was corrected after it was in the chart. */
  corrected?: boolean;
  /** A printed range that decides nothing: no status word, these words. */
  unread?: UnreadRange;
}
export interface SentenceOptions {
  /** Accepted so the caller can name the test in one place; the point sentence itself starts with the date (contract). */
  markerName?: string;
  /** "milligrams per decilitre"; default: from the unit. */
  unitWords?: string;
  /** The value as it is shown ("142"); default: the number. */
  valueText?: string;
  words?: PointWords;
  /** The point was converted: its range is the report's own, in the unit the report printed it in; `approx` is our converted figure ("100 mg/dL"), marked as such. */
  converted?: { printed: { text: string; unit: string }; approx: string | null };
}

/**
 * "14 Jun 2026, 142 milligrams per decilitre, High, report range under 100", then ", unverified" and ", source deleted" when true. A point with no printed range says
 * "No range on report" and no range. A source-deleted point says so in words (STORY-084 AC3).
 */
export function pointSentence(p: SentencePoint, o: SentenceOptions = {}): string {
  const w = o.words ?? ENGLISH_WORDS;
  const parts = [dayMonthYear(p.date), `${o.valueText ?? num(p.value)} ${o.unitWords ?? unitWords(p.unit)}`, ...(p.unread ? [] : [statusWord(p.status, w)])];
  const range = p.status === 'no_range' ? null : rangeText(p.band, w, p.limit);
  if (p.unread) parts.push(`${w.reportRange} ${unreadWords(p.unread, w.asPrinted)}`);
  else if (o.converted && p.status !== 'no_range') parts.push(convertedClause(o.converted, w));
  else if (range) parts.push(`${w.reportRange} ${range}`);
  if (!p.verified) parts.push(w.unverified);
  if (p.corrected) parts.push(w.corrected ?? 'corrected');
  if (p.sourceDeleted) parts.push(w.sourceDeleted);
  return parts.join(', ');
}

/** "report range under 2.6 mmol/L as printed, about 100 mg/dL": the printed range first, in its own unit; the converted figure is ours and says so. Never a rounded bound that looks printed. */
export function convertedClause(c: { printed: { text: string; unit: string }; approx: string | null }, w: PointWords = ENGLISH_WORDS): string {
  const head = `${w.reportRange} ${c.printed.text} ${c.printed.unit} ${w.asPrinted}`;
  return c.approx ? `${head}, ${w.about} ${c.approx}` : head;
}

/** The band label of a converted point: "LDL cholesterol: report range under 2.6 mmol/L as printed, about 100 mg/dL". */
export const convertedBandLabel = (i: { markerName: string; printed: { text: string; unit: string }; approx: string | null; words?: PointWords }): string =>
  `${i.markerName}: ${convertedClause(i, i.words)}`;

/**
 * Significant figures of a bound exactly as the report printed it: every digit without the leading zeros, trailing zeros included, whether after a decimal point or in a whole number
 * ("1.0" has 2, "2.60" has 3, "0.85" has 2, "100" has 3, "150" has 3), with a minimum of 2 (one figure would turn 3867 into "about 4000"). A whole number's trailing zeros count on purpose:
 * dropping them would shrink the converted figure to a precision the report did not print.
 */
export function printedFigures(printed: string): number {
  const digits = printed.trim().replace(/^[+-]/, '').replace('.', '').replace(/^0+/, '');
  return Math.max(2, digits.length);
}

/** A converted bound with the significant figures of the printed bound text ("2.6" gives 100; "2.60" gives 101; "1.0" gives 39 for 38.67), rounded half away from zero. Pass the text as printed, never a parsed number. */
export function approxBound(converted: number, printedText: string): number {
  const sf = printedFigures(printedText);
  if (converted === 0 || !Number.isFinite(converted)) return converted;
  const mag = Math.floor(Math.log10(Math.abs(converted)));
  const f = 10 ** (sf - 1 - mag);
  const x = Math.abs(converted) * f;
  return Math.sign(converted) * Math.floor(x + 0.5 + 1e-9) / f;
}

/** "Ravi, LDL cholesterol: 6 results, latest 142 mg/dL, High". The name starts it only when two or more people can be chosen (`personName` null otherwise). */
export function summaryLine(i: { personName: string | null; markerName: string; count: number; latest: string; unit: string; statusWord: string; words?: PointWords }): string {
  const w = i.words ?? ENGLISH_WORDS;
  const head = i.personName ? `${i.personName}, ${i.markerName}` : i.markerName;
  return `${head}: ${i.count} ${i.count === 1 ? w.result : w.results}, ${w.latest} ${[i.latest, i.unit].filter((x) => x !== '').join(' ')}${i.statusWord ? `, ${i.statusWord}` : ''}`;
}

/**
 * The band label. "LDL cholesterol: report range under 100 mg/dL"; with `printed` (the report's unit differed): "Report range under 100 mg/dL, converted from the printed under 2.6 mmol/L";
 * no band: "LDL cholesterol: No range on report", or with `unread` the printed words. `printed.text` is the printed range in words ("under 2.6").
 */
export function bandLabel(i: { markerName: string; band: { low: number | null; high: number | null } | null; limit?: LimitWord; unit: string; printed?: { text: string; unit: string } | null; words?: PointWords; unread?: UnreadRange }): string {
  const w = i.words ?? ENGLISH_WORDS;
  if (i.unread) return `${i.markerName}: ${w.reportRange} ${unreadWords(i.unread, w.asPrinted)}`;
  const r = rangeText(i.band, w, i.limit);
  if (!r) return `${i.markerName}: ${w.noRange}`;
  if (i.printed) { const head = `${w.reportRange} ${r} ${i.unit}`; return `${head.charAt(0).toUpperCase()}${head.slice(1)}, ${w.converted} ${i.printed.text} ${i.printed.unit}`; }
  return `${i.markerName}: ${w.reportRange} ${r} ${i.unit}`;
}

/** The accessible name of a marker on a chart with more than one series: the test name first (plan D5). */
export function pointLabel(p: SentencePoint, o: SentenceOptions & { markerName: string }): string {
  return `${o.markerName}, ${pointSentence(p, o)}`;
}

/** "For Ravi"; your own person: "For Asha (you)". */
export const personLine = (i: { name: string; isYou: boolean }): string => (i.isYou ? `For ${i.name} (you)` : `For ${i.name}`);

/** The three texts of a Trends list row: "6 results", "142 mg/dL", "Last: 14 Jun 2026". */
export function rowTexts(i: { count: number; latest: string; unit: string; lastDate: string }): { count: string; latest: string; last: string } {
  return { count: `${i.count} ${i.count === 1 ? 'result' : 'results'}`, latest: `${i.latest} ${i.unit}`, last: `Last: ${dayMonthYear(i.lastDate)}` };
}

/** The series limit message (STORY-027 AC-7); the number is the configured one, never typed here. */
export const limitMessage = (max: number = chartConfig.maxSeries): string => `You can show up to ${max} tests on one chart`;

/** A "date" of a point id, for ids that must be valid in a test id or an element id: letters, digits, dash and underscore only. */
export const safeKey = (s: string): string => s.replace(/[^A-Za-z0-9_-]/g, '_');
