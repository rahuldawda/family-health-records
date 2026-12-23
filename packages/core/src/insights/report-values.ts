// S5-B9: what a report row and the report screen say about the values read from one report (STORY-025 chips, DF-3 values line). Pure. A value is "checked" when a
// person confirmed it or the app accepted it; "waiting" while it is pending; a rejected value is never counted. Nothing here holds a marker name or a number to show.
import { statusOf, type Bound } from './status.ts';

export interface ValueRow {
  documentId: string;
  status: string;
  /** The printed flag, when there is one ("H", "L", "High", "Low", ...). */
  flag: string | null;
  /** The number as printed, in the unit of refLow and refHigh (never the normalised value). */
  value: number | null;
  /** Set when the report printed a sign before the number ("<50"). */
  bound?: Bound;
  refLow: number | null;
  refHigh: number | null;
  /** The range as printed ("< 200"): a strict bound is exclusive. */
  refText?: string | null;
  /** The unit as printed, when there is one: a range in words may end in it. */
  unit?: string;
}
export interface ValueCounts { read: number; checked: number; waiting: number; out: number; outHigh: number; outLow: number }
export const NO_VALUES: ValueCounts = { read: 0, checked: 0, waiting: 0, out: 0, outHigh: 0, outLow: 0 };

const CHECKED = new Set(['confirmed', 'auto_accepted']);

const HIGH_WORDS = new Set(['h', 'hh', 'high', '(h)', '\u2191']);
const LOW_WORDS = new Set(['l', 'll', 'low', '(l)', '\u2193']);

/** Out of range, as the report says, by the one rule of `statusOf`: the printed flag, else the range printed on the same report; a value with neither never counts. */
export function outOfRange(r: Pick<ValueRow, 'flag' | 'value' | 'bound' | 'refLow' | 'refHigh' | 'refText' | 'unit'>): 'high' | 'low' | null {
  const f = (r.flag ?? '').trim().toLowerCase();
  const flag = HIGH_WORDS.has(f) ? 'H' : LOW_WORDS.has(f) ? 'L' : null;
  const s = statusOf({ flag, value: r.value, bound: r.bound ?? null, refLow: r.refLow, refHigh: r.refHigh, refText: r.refText ?? null, unit: r.unit ?? null });
  return s === 'high' || s === 'low' ? s : null;
}

/** Counts per report over checked and pending values only. */
export function valueCounts(rows: readonly ValueRow[]): Map<string, ValueCounts> {
  const m = new Map<string, ValueCounts>();
  for (const r of rows) {
    const checked = CHECKED.has(r.status);
    if (!checked && r.status !== 'pending') continue;
    const c = m.get(r.documentId) ?? { ...NO_VALUES };
    c.read += 1;
    if (checked) {
      c.checked += 1;
      const o = outOfRange(r);
      if (o) { c.out += 1; if (o === 'high') c.outHigh += 1; else c.outLow += 1; }
    } else c.waiting += 1;
    m.set(r.documentId, c);
  }
  return m;
}

export type ValuesLineKey = 'readNoneChecked' | 'someChecked' | 'allChecked' | 'noneReadPdf' | 'notRead';
export interface ValuesLine { key: ValuesLineKey; n: number; c: number; w: number }

/** Which of the five sentences of the report screen is true for this report. `isPdf` is the stored file's type. */
export function valuesLine(c: Pick<ValueCounts, 'read' | 'checked' | 'waiting'>, isPdf: boolean): ValuesLine {
  const n = c.read;
  if (n === 0) return { key: isPdf ? 'noneReadPdf' : 'notRead', n: 0, c: 0, w: 0 };
  if (c.checked === 0) return { key: 'readNoneChecked', n, c: 0, w: c.waiting };
  if (c.waiting === 0) return { key: 'allChecked', n, c: c.checked, w: 0 };
  return { key: 'someChecked', n, c: c.checked, w: c.waiting };
}
