// S5-B9: what a report row and the report screen say about the values read from one report (STORY-025 chips, DF-3 values line). Pure. A value is "checked" when a
// person confirmed it or the app accepted it; "waiting" while it is pending; a rejected value is never counted. Nothing here holds a marker name or a number to show.

export interface ValueRow {
  documentId: string;
  status: string;
  /** The printed flag, when there is one ("H", "L", "High", "Low", ...). */
  flag: string | null;
  value: number | null;
  refLow: number | null;
  refHigh: number | null;
  /** False when Trends cannot draw this value (`canDraw`, series.ts). */
  drawable?: boolean;
}
/** `notDrawn`: checked values that Trends cannot draw. */
export interface ValueCounts { read: number; checked: number; waiting: number; out: number; outHigh: number; outLow: number; notDrawn: number }
export const NO_VALUES: ValueCounts = { read: 0, checked: 0, waiting: 0, out: 0, outHigh: 0, outLow: 0, notDrawn: 0 };

const CHECKED = new Set(['confirmed', 'auto_accepted']);

/** Out of range, as the report says: the printed flag, else the range printed on the same report; a value with neither never counts. */
export function outOfRange(r: Pick<ValueRow, 'flag' | 'value' | 'refLow' | 'refHigh'>): 'high' | 'low' | null {
  const f = (r.flag ?? '').trim().toLowerCase();
  if (f !== '') {
    if (f === 'h' || f === 'hh' || f === 'high' || f === '(h)' || f === '\u2191') return 'high';
    if (f === 'l' || f === 'll' || f === 'low' || f === '(l)' || f === '\u2193') return 'low';
    return null;
  }
  if (r.value === null) return null;
  if (r.refHigh !== null && r.value > r.refHigh) return 'high';
  if (r.refLow !== null && r.value < r.refLow) return 'low';
  return null;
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
      if (r.drawable === false) c.notDrawn += 1;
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

export type ValuesPartKey = 'noneReadPdf' | 'notRead' | 'read' | 'inTrends' | 'waiting' | 'notDrawn' | 'noDate';
export interface ValuesPart { key: ValuesPartKey; n: number }

/**
 * The sentences of the report screen's values line, in order (design contract S5-A12 sections 3 and 5). "In Trends" is said only of values the chart draws; a report
 * with no date never says it. A part that would count 0 is left out.
 */
export function valuesParts(c: Pick<ValueCounts, 'read' | 'checked' | 'waiting'> & Partial<Pick<ValueCounts, 'notDrawn'>>, o: { isPdf: boolean; dated: boolean }): ValuesPart[] {
  if (c.read === 0) return [{ key: o.isPdf ? 'noneReadPdf' : 'notRead', n: 0 }];
  const notDrawn = c.notDrawn ?? 0;
  const parts: ValuesPart[] = c.checked === 0
    ? [{ key: 'read', n: c.read }]
    : [{ key: 'inTrends', n: o.dated ? c.checked - notDrawn : 0 }, { key: 'waiting', n: c.waiting }, { key: 'notDrawn', n: o.dated ? notDrawn : 0 }];
  const shown = parts.filter((p) => p.n > 0);
  return o.dated ? shown : [...shown, { key: 'noDate', n: 0 }];
}
