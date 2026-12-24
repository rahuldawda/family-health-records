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

/** The status a screen shows, or null for none at all (design section 125): the result is neither a number nor a sign with a number ("Nil", "Trace", "2-4"), no H or L is printed and the report prints a range
 *  or reference. High and Low are not words for it, and "No range on report" would not be true; the result and the printed reference are left to say it. */
export function shownStatus(r: PrintedRow, onCode?: (code: string) => void): Status | null {
  const s = printedStatus(r, onCode);
  const inWords = (r.valueOriginal ?? '').trim() !== '' && printedValue(r.valueOriginal) === null;
  const reference = typeof r.refLow === 'number' || typeof r.refHigh === 'number' || (r.refText ?? '').trim() !== '';
  return s === 'no_range' && inWords && reference ? null : s;
}
