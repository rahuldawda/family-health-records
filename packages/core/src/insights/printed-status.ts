// High, Low or In range from what the report printed: the printed number against the printed range, both in the printed unit (decision O5 = B, clinical ruling 23 Dec 2026).
// The normalised value is in the dictionary's unit and must never be compared with these bounds: LDL 3.7 mmol/L with the range "< 4.1" would read High.
import { ungrouped } from '../extraction/parse.ts';
import { isPlainNumber } from '../extraction/units.ts';
import { statusOf, type Bound, type Status } from './status.ts';

export interface PrintedRow {
  flag: string | null;
  /** The number as printed, in the printed unit ("3.7", "1,50,000"); null, empty or not a number the report parser reads means the range cannot decide. */
  valueOriginal: string | null;
  refLow: number | null;
  refHigh: number | null;
  refText?: string | null;
  /** The unit as printed. */
  unit?: string | null;
}

export function printedNumber(text: string | null): number | null {
  // digit separators by the report parser's own grouping rule
  const s = text === null ? '' : ungrouped(text.trim());
  return s !== '' && isPlainNumber(s) ? Number(s) : null;
}

const SIGNS: Record<string, Bound> = { '<': '<', '<=': '<=', '≤': '<=', '>': '>', '>=': '>=', '≥': '>=' };

/** The printed value for judging: a plain number, or a sign and a number ("<50"). Anything else is null. */
export function printedValue(text: string | null): { value: number; bound: Bound | null } | null {
  // trimmed first and split at the sign, so no pattern runs over a long stretch of spaces
  const s = (text ?? '').trim();
  const sign = /^(?:<=|>=|[≤≥<>])/.exec(s)?.[0] ?? '';
  const value = printedNumber(s.slice(sign.length));
  return value === null ? null : { value, bound: sign ? SIGNS[sign]! : null };
}

/** A signed result as printed ("< 50"), with the space between sign and number made a no-break one, so the two never part over two lines. Any other text is unchanged. */
export function shownValue(text: string): string {
  // trimmed first and split at the sign: no pattern runs over a stretch of spaces
  const s = text.trim();
  const sign = /^(?:<=|>=|[≤≥<>])/.exec(s)?.[0] ?? '';
  if (!sign) return text;
  const rest = s.slice(sign.length);
  return `${sign}${rest === rest.trimStart() ? '' : '\u00a0'}${rest.trimStart()}`;
}

/** Words of a printed range with each comparison sign kept with its number ("< 130"): the space between them is made a no-break one, so a line never ends on the sign. */
export function keepSign(text: string): string {
  return text.replace(/(<=|>=|[<>≤≥]) (?=\d)/g, '$1\u00a0');
}

export function printedStatus(r: PrintedRow, onCode?: (code: string) => void): Status {
  const v = printedValue(r.valueOriginal);
  return statusOf({ flag: r.flag, value: v?.value ?? null, bound: v?.bound ?? null, refLow: r.refLow, refHigh: r.refHigh, refText: r.refText ?? null, unit: r.unit ?? null }, onCode);
}

/** The words of a printed range that decides nothing: a number with no limit read from it and no printed H or L (design section 125, docs/clinical/range-scale-mismatch.md). The screen then shows
 *  and speaks no status and says these words. Null: the status is shown as ever. The one rule for the report page, Home and Trends. */
export function unreadRange(status: Status, refText: string | null | undefined): string | null {
  return status === 'no_range' ? (refText ?? '').trim() || null : null;
}

/** Such words as a screen says them. `converted`: the value beside them is shown in another unit than the report printed, so they say they are "as printed". */
export interface UnreadRange { words: string; converted: boolean }
export const unreadWords = (u: UnreadRange, asPrinted: string): string => (u.converted ? `${u.words} ${asPrinted}` : u.words);

/** The status a screen shows, or null for none at all (design section 125): the report prints a range or reference that decides nothing (a result in words, "Nil"; or a number beside a range the parser
 *  did not read as limits, "Desirable < 200") and no H or L is printed. "No range on report" would not be true; the result and the printed reference are left to say it. A signed result is "unclear", not null. */
export function shownStatus(r: PrintedRow, onCode?: (code: string) => void): Status | null {
  const s = printedStatus(r, onCode);
  const limits = typeof r.refLow === 'number' || typeof r.refHigh === 'number';
  return (s === 'no_range' && limits) || unreadRange(s, r.refText) !== null ? null : s;
}
