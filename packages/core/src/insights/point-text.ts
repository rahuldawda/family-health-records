// S5-B7 (STORY-026 AC8, STORY-084 AC3, STORY-094 AC2): the words of a chart, as plain strings. Pure: no I/O, no globals, nothing logged. The marker name, the value text and
// the status word come from the caller (the dictionary, `displayValue`, the catalogue); this file only puts them in order. Both apps and the table view read these same strings,
// so a screen reader gets, point by point, what the chart shows (contract S5-B7 "Point sentence").
import chartConfig from './chart-config.json' with { type: 'json' };
import type { Status } from './status.ts';

/** The fixed words the sentences use. English; the app may pass its catalogue's words instead. */
export interface PointWords {
  high: string; low: string; inRange: string; noRange: string;
  unverified: string; sourceDeleted: string;
  reportRange: string; under: string; over: string; to: string;
  result: string; results: string; latest: string;
  converted: string; printed: string;
}
export const ENGLISH_WORDS: PointWords = {
  high: 'High', low: 'Low', inRange: 'In range', noRange: 'No range on report',
  unverified: 'unverified', sourceDeleted: 'source deleted',
  reportRange: 'report range', under: 'under', over: 'over', to: 'to',
  result: 'result', results: 'results', latest: 'latest',
  converted: 'converted from the printed', printed: 'the printed',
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
/** "under 100", "over 60" or "150 to 199"; null when the report printed no range. */
export function rangeText(band: { low: number | null; high: number | null } | null, w: Pick<PointWords, 'under' | 'over' | 'to'> = ENGLISH_WORDS): string | null {
  if (!band) return null;
  const { low, high } = band;
  if (low !== null && high !== null) return `${num(low)} ${w.to} ${num(high)}`;
  if (high !== null) return `${w.under} ${num(high)}`;
  if (low !== null) return `${w.over} ${num(low)}`;
  return null;
}

export const statusWord = (status: Status, w: Pick<PointWords, 'high' | 'low' | 'inRange' | 'noRange'> = ENGLISH_WORDS): string =>
  status === 'high' ? w.high : status === 'low' ? w.low : status === 'in_range' ? w.inRange : w.noRange;

export interface SentencePoint {
  date: string; value: number; unit: string; status: Status;
  band: { low: number | null; high: number | null } | null;
  verified: boolean; sourceDeleted: boolean;
}
export interface SentenceOptions {
  /** Accepted so the caller can name the test in one place; the point sentence itself starts with the date (contract). */
  markerName?: string;
  /** "milligrams per decilitre"; default: from the unit. */
  unitWords?: string;
  /** The value as it is shown ("142"); default: the number. */
  valueText?: string;
  words?: PointWords;
}

/**
 * "14 Jun 2026, 142 milligrams per decilitre, High, report range under 100", then ", unverified" and ", source deleted" when true. A point with no printed range says
 * "No range on report" and no range. A source-deleted point says so in words (STORY-084 AC3).
 */
export function pointSentence(p: SentencePoint, o: SentenceOptions = {}): string {
  const w = o.words ?? ENGLISH_WORDS;
  const parts = [dayMonthYear(p.date), `${o.valueText ?? num(p.value)} ${o.unitWords ?? unitWords(p.unit)}`, statusWord(p.status, w)];
  const range = p.status === 'no_range' ? null : rangeText(p.band, w);
  if (range) parts.push(`${w.reportRange} ${range}`);
  if (!p.verified) parts.push(w.unverified);
  if (p.sourceDeleted) parts.push(w.sourceDeleted);
  return parts.join(', ');
}

/** "Ravi, LDL cholesterol: 6 results, latest 142 mg/dL, High". The name starts it only when two or more people can be chosen (`personName` null otherwise). */
export function summaryLine(i: { personName: string | null; markerName: string; count: number; latest: string; unit: string; statusWord: string; words?: PointWords }): string {
  const w = i.words ?? ENGLISH_WORDS;
  const head = i.personName ? `${i.personName}, ${i.markerName}` : i.markerName;
  return `${head}: ${i.count} ${i.count === 1 ? w.result : w.results}, ${w.latest} ${i.latest} ${i.unit}, ${i.statusWord}`;
}

/**
 * The band label. "LDL cholesterol: report range under 100 mg/dL"; when the band was converted from the printed unit: "..., converted from the printed under 2.6 mmol/L".
 * `printed` is the range as the report printed it, in its own unit.
 */
export function bandLabel(i: { markerName: string; band: { low: number | null; high: number | null } | null; unit: string; printed?: { band: { low: number | null; high: number | null } | null; unit: string } | null; words?: PointWords }): string | null {
  const w = i.words ?? ENGLISH_WORDS;
  const r = rangeText(i.band, w);
  if (!r) return null;
  const base = `${i.markerName}: ${w.reportRange} ${r} ${i.unit}`;
  const printed = i.printed ? rangeText(i.printed.band, w) : null;
  return printed && i.printed ? `${base}, ${w.converted} ${printed} ${i.printed.unit}` : base;
}

/** The series limit message (STORY-027 AC-7); the number is the configured one, never typed here. */
export const limitMessage = (max: number = chartConfig.maxSeries): string => `You can show up to ${max} tests on one chart`;

/** A "date" of a point id, for ids that must be valid in a test id or an element id: letters, digits, dash and underscore only. */
export const safeKey = (s: string): string => s.replace(/[^A-Za-z0-9_-]/g, '_');
