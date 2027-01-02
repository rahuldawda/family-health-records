// STORY-130 (owner decision OD-059; tokens.md 4.3; docs/clinical/range-bar.md), first built as STORY-107: where a value stands against the range printed on the same report,
// or that no bar is drawn. The mark stands at the value's true place inside the range and, outside it, as far out as the value is, up to one range width; further out a double
// arrow says the bar ends there. That end is a drawing limit, the same for every test, and never a grade of how serious a result is. It never contradicts the status word. Pure; nothing is logged.
import { ungrouped } from '../extraction/parse.ts';
import { grouped } from './home-groups.ts';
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
  /** The limits as the row's words show them, when those are not `low` and `high` (a converted value): written under the band. */
  shownLimits?: { low: number | null; high: number | null };
}
export type RangeLineSize = 'table' | 'small' | 'card' | 'calm';
/**
 * The bar's own measures in px (web) or dp (Android); they do not follow the text size. The big bar is 18, the small one 16.
 * `inside` and `outside`: the mark's width in the range and beyond it. `gap`: between the band and a mark beyond it. `arrow`: the room for the double arrow. `side` and `rest` (cards and Calm, which stand
 * alone and give the room to the side in use): the track beside the band when the value is in range, and on the side not in use when it is not.
 */
interface Measures { inside: number; outside: number; gap: number; arrow: number; height: number; band: number; mark: number; track: number; side: number | null; rest: number; ring: number; hollow: number; arrowLine: number }
export const RANGE_LINE_SIZES: Readonly<Record<RangeLineSize, Measures>> = {
  // the look (STORY-132; docs/design/look/components.md section 4): a grey band on a fine line. `table` is its big bar, for a result out of range; `small` the one of a row in range
  table: { inside: 4, outside: 10, gap: 2, arrow: 11, height: 18, band: 4, mark: 13, track: 1, side: null, rest: 0, ring: 1, hollow: 1.5, arrowLine: 1.5 },
  small: { inside: 3, outside: 8, gap: 2, arrow: 8, height: 16, band: 3, mark: 13, track: 1, side: 8, rest: 6, ring: 1, hollow: 1.25, arrowLine: 1.5 },
  card: { inside: 6, outside: 16, gap: 3, arrow: 18, height: 24, band: 14, mark: 24, track: 2, side: 40, rest: 16, ring: 1, hollow: 2, arrowLine: 2.5 },
  calm: { inside: 8, outside: 20, gap: 4, arrow: 22, height: 28, band: 8, mark: 28, track: 3, side: 40, rest: 16, ring: 1, hollow: 2.5, arrowLine: 2.5 },
};
/** Narrower than this for one range width, places can no longer be told apart: no bar. */
const MIN_TRAVEL = 30;

export interface RangeLineLayout {
  /** The mark's centre. */
  markerX: number;
  segmentStart: number; segmentEnd: number;
  /** A side the report gives no limit for: no edge and no track there. */
  openStart: boolean; openEnd: boolean;
  trackStart: number; trackEnd: number;
  /** More than one range width out: the mark stays at the end and a double arrow stands beyond it. */
  beyond: 'low' | 'high' | null;
}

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

/** The value and the side it is on, or null when no bar may be drawn for this row, at any width. */
function placeable(row: RangeLineRow): { value: number; unit: number } | null {
  const { low, high, status } = row;
  if (status !== 'high' && status !== 'low' && status !== 'in_range') return null;
  // thousands commas are part of a plain number ("6,800", "2,45,000")
  const text = ungrouped(row.valueText.trim());
  if (!PLAIN.test(text) || (low === null && high === null)) return null;
  if ((low !== null && !Number.isFinite(low)) || (high !== null && !Number.isFinite(high))) return null;
  const unit = low !== null && high !== null ? high - low : (low ?? high)!;
  if (!(unit > 0)) return null;
  if (squash(row.unit) !== squash(row.rangeUnit) || !isOneRange(row)) return null;
  const value = Number(text);
  // the printed numbers must give the same word as the row: a printed H or L that disagrees with them gives no bar
  if (statusOf({ flag: null, value, refLow: low, refHigh: high, refText: row.refText, unit: row.unit }) !== status) return null;
  // and the place must agree with it too. A strict "< 200" with 200 is High and stands right at the limit, outside the band
  if (status === 'high' ? high === null || value < high : status === 'low' ? low === null || value > low : (low !== null && value < low) || (high !== null && value > high)) return null;
  return { value, unit };
}

/** True when this row has a bar wherever there is room for one. */
export const hasRangeLine = (row: RangeLineRow | null): boolean => row !== null && placeable(row) !== null;

/** Where everything stands in a bar of this width; null when there is none. One "travel" stands for one range width (for one limit: the limit itself), the same inside and outside the band. */
export function rangeLineLayout(row: RangeLineRow, width: number, size: RangeLineSize): RangeLineLayout | null {
  const at = placeable(row);
  if (!at) return null;
  const { low, high, status } = row;
  const { value, unit } = at;
  const openStart = low === null;
  const openEnd = high === null;
  const m = RANGE_LINE_SIZES[size];
  let travel: number;
  let segmentStart: number;
  let segmentEnd: number;
  let trackStart = m.arrow;
  let trackEnd = width - m.arrow;
  if (m.side === null) {
    // tables: the band is always in the same place, so that rows compare down the page
    travel = (width - 2 * m.arrow - 2 * m.gap - m.inside - 2 * m.outside) / 3;
    segmentStart = m.arrow + m.outside + travel + m.gap;
    segmentEnd = openEnd ? width - m.arrow : segmentStart + travel + m.inside;
  } else if (status === 'in_range') {
    segmentStart = openStart ? 0 : m.side;
    segmentEnd = openEnd ? width : width - m.side;
    travel = (segmentEnd - segmentStart - m.inside) / (openEnd ? 2 : 1);
    trackStart = 0;
    trackEnd = width;
  } else {
    const rest = (status === 'high' ? openStart : openEnd) ? 0 : m.rest;
    travel = (width - rest - m.inside - m.gap - m.outside - m.arrow) / 2;
    if (status === 'high') {
      segmentStart = rest;
      segmentEnd = rest + travel + m.inside;
      trackStart = 0;
    } else {
      segmentEnd = width - rest;
      segmentStart = segmentEnd - travel - m.inside;
      trackEnd = width;
    }
  }
  if (travel < MIN_TRAVEL) return null;
  const out = { segmentStart, segmentEnd, openStart, openEnd, trackStart: openStart ? segmentStart : trackStart, trackEnd: openEnd ? segmentEnd : trackEnd };
  if (status === 'in_range') {
    const first = segmentStart + m.inside / 2;
    return { ...out, beyond: null, markerX: Math.min(first + Math.max(0, (value - (low ?? 0)) / unit) * travel, segmentEnd - m.inside / 2) };
  }
  const t = (status === 'high' ? value - high! : low! - value) / unit;
  const away = m.gap + m.outside / 2 + Math.min(t, 1) * travel;
  return { ...out, beyond: t > 1 + 1e-9 ? status as 'high' | 'low' : null, markerX: status === 'high' ? segmentEnd + away : segmentStart - away };
}

export interface RangeLineShapes {
  track: string;
  /** Filled and with an edge; the side without a limit has no edge. */
  segment: string;
  marker: string; markerLine: number;
  /** The double arrow, or null. */
  arrow: string | null; arrowLine: number;
}
const r2 = (n: number): string => String(Math.round(n * 100) / 100);

/** The bar as SVG paths, the same drawing for both apps. The mark's own line lies round it (the ring) or, when `hollow`, inside its outer edge. */
export function rangeLineShapes(at: RangeLineLayout, width: number, size: RangeLineSize, status: Status, hollow = false): RangeLineShapes {
  const m = RANGE_LINE_SIZES[size];
  const mid = m.height / 2;
  const top = mid - m.band / 2;
  const bottom = mid + m.band / 2;
  const edge = m.track / 2;
  const a = at.openStart ? at.segmentStart : at.segmentStart + edge;
  const b = at.openEnd ? at.segmentEnd : at.segmentEnd - edge;
  const track = [at.openStart ? '' : `M${r2(at.trackStart)} ${r2(mid)}H${r2(at.segmentStart)}`, at.openEnd ? '' : `M${r2(at.segmentEnd)} ${r2(mid)}H${r2(at.trackEnd)}`].join('');
  const segment = at.openStart
    ? `M${r2(a)} ${r2(top)}H${r2(b)}V${r2(bottom)}H${r2(a)}`
    : `M${r2(b)} ${r2(top)}H${r2(a)}V${r2(bottom)}H${r2(b)}${at.openEnd ? '' : 'Z'}`;
  const markerLine = hollow ? m.hollow : m.ring;
  const grow = (hollow ? -1 : 1) * markerLine / 2;
  const x = at.markerX;
  let marker: string;
  if (status === 'in_range') {
    const r = m.inside / 2 + grow;
    const y = m.mark / 2 + grow - r;
    marker = `M${r2(x - r)} ${r2(mid - y)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(x + r)} ${r2(mid - y)}V${r2(mid + y)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(x - r)} ${r2(mid + y)}Z`;
  } else {
    // an equilateral triangle, grown evenly on all three sides
    const r = m.outside / 2 + grow * Math.sqrt(3);
    const tall = (m.outside / 2) * (Math.sqrt(3) / 2);
    const up = status === 'high' ? 1 : -1;
    const tip = mid - up * (tall + 2 * grow);
    const base = mid + up * (tall + grow);
    marker = `M${r2(x)} ${r2(tip)}L${r2(x + r)} ${r2(base)}H${r2(x - r)}Z`;
  }
  let arrow: string | null = null;
  if (at.beyond) {
    const dir = at.beyond === 'high' ? 1 : -1;
    const from = (at.beyond === 'high' ? width - m.arrow : m.arrow) + dir * m.arrow * 0.15;
    const q = m.arrow * 0.38;
    const chevron = (p: number) => `M${r2(p)} ${r2(mid - q)}L${r2(p + dir * q)} ${r2(mid)}L${r2(p)} ${r2(mid + q)}`;
    arrow = chevron(from) + chevron(from + dir * m.arrow * 0.4);
  }
  return { track, segment, marker, markerLine, arrow, arrowLine: m.arrowLine };
}

/** A digit's width against the text size in the widest system font we draw in. */
const DIGIT = 0.64;
/** Closer than this, two limits would read as one number. */
const LIMITS_APART = 8;
export interface RangeLineLimit { side: 'low' | 'high'; text: string; x: number; width: number }

/** The printed limits under the band's ends (cards and Calm; a table has the range text beside the bar). Each is centred on its end and kept inside the bar; when two do not fit, neither is drawn. */
export function rangeLineLimits(row: RangeLineRow, at: RangeLineLayout, width: number, fontSize: number): RangeLineLimit[] {
  const shown = row.shownLimits ?? row;
  const limit = (side: 'low' | 'high', n: number | null, end: number): RangeLineLimit[] => {
    if (row[side] === null || n === null) return [];
    const text = grouped(String(n));
    const w = text.length * fontSize * DIGIT;
    return [{ side, text, width: w, x: Math.min(Math.max(end, w / 2), width - w / 2) }];
  };
  const out = [...limit('low', shown.low, at.segmentStart), ...limit('high', shown.high, at.segmentEnd)];
  if (out.some((l) => l.width > width)) return [];
  return out.length === 2 && out[1]!.x - out[0]!.x < (out[0]!.width + out[1]!.width) / 2 + LIMITS_APART ? [] : out;
}
