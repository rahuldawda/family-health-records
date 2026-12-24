// STORY-107 (tokens.md 4.3): where the marker of the range line sits against the range printed on the same report, or that no line is drawn.
// The picture says which side of the range a value is on, never how far, and never contradicts the status word. Pure; nothing is logged.
import { statusOf, type Status } from './status.ts';

export interface RangeLineRow {
  /** The value as shown, in `unit`. Anything that is not a plain number ("<0.5", "Positive") gives no line. */
  valueText: string;
  unit: string;
  /** The limits, in `rangeUnit`. */
  low: number | null;
  high: number | null;
  rangeUnit: string;
  /** The range as printed, when there is one. Anything but one range (tiers, by sex or age) gives no line. */
  refText: string | null;
  status: Status;
}
export interface RangeLineLayout { markerX: number; segmentStart: number; segmentEnd: number; openStart: boolean; openEnd: boolean }

/** The track left and right of a two-limit segment. */
const INSET = 40;
/** The gap between a segment end and the one place for a value beyond it: half a marker and this. */
const PAST = 4;

const PLAIN = /^-?\d+(?:\.\d+)?$/;
const NUM = '-?\\d[\\d,]*(?:\\.\\d+)?';
const TWO = new RegExp(`^${NUM} ?(?:-|\u2013|\u2014|to) ?${NUM}$`, 'i');
const UPPER = new RegExp(`^(?:(?:<=?|\u2264|up ?to) ?|(?:below|less than) )${NUM}$`, 'i');
const LOWER = new RegExp(`^(?:(?:>=?|\u2265) ?|(?:above|more than) )${NUM}$`, 'i');

const squash = (s: string): string => s.toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/\s+/g, '');

/** The range without a unit at its end: the row's own, or (for a converted value, whose range text is in the printed unit) one word with "/" or "%". */
function withoutUnit(text: string, units: string[]): string {
  for (let at = 1; at < text.length; at++) if (/[\d ]/.test(text[at - 1]!) && units.includes(squash(text.slice(at)))) return text.slice(0, at).trimEnd();
  return text.replace(/(\d) ?[^\s\d,;:]*[/%][^\s,;:]*$/, '$1');
}

/** Is the printed text exactly one range, of the shape these limits have? No text at all leaves the limits as the one range there is. */
function isOneRange(r: RangeLineRow): boolean {
  const text = (r.refText ?? '').trim().replace(/\s+/g, ' ');
  if (text === '') return true;
  if (text.length > 80) return false;
  const bare = withoutUnit(text, [squash(r.unit), squash(r.rangeUnit)]);
  if (r.low !== null && r.high !== null) return TWO.test(bare);
  return r.high !== null ? UPPER.test(bare) : LOWER.test(bare);
}

export function rangeLineLayout(row: RangeLineRow, width: number, markerWidth: number): RangeLineLayout | null {
  const { low, high, status } = row;
  if (status !== 'high' && status !== 'low' && status !== 'in_range') return null;
  if (!PLAIN.test(row.valueText) || (low === null && high === null)) return null;
  if ((low !== null && !Number.isFinite(low)) || (high !== null && !Number.isFinite(high))) return null;
  if (low !== null && high !== null ? low >= high : (low ?? high) === 0) return null;
  if (squash(row.unit) !== squash(row.rangeUnit) || !isOneRange(row)) return null;
  const value = Number(row.valueText);
  const side: Status = low !== null && value < low ? 'low' : high !== null && value > high ? 'high' : 'in_range';
  // Both the number's place and the status rule must say the same as the row's word: a strict "< 200" with 200 is High by the rule and inside by the number.
  if (side !== status || statusOf({ flag: null, value, refLow: low, refHigh: high, refText: row.refText, unit: row.unit }) !== status) return null;

  const openStart = low === null;
  const openEnd = high === null;
  const segmentStart = openStart ? 0 : INSET;
  const segmentEnd = openEnd ? width : width - INSET;
  const half = markerWidth / 2;
  const span = width - INSET - half;
  let markerX: number;
  if (side === 'low') markerX = INSET - half - PAST;
  else if (side === 'high') markerX = width - INSET + half + PAST;
  else if (openStart) markerX = Math.max(half, width - INSET - ((high! - value) / Math.abs(high!)) * span);
  else if (openEnd) markerX = Math.min(width - half, INSET + ((value - low!) / Math.abs(low!)) * span);
  else markerX = INSET + ((value - low!) / (high! - low!)) * (width - 2 * INSET);
  return { markerX, segmentStart, segmentEnd, openStart, openEnd };
}
