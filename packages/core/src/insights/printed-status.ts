// High, Low or In range from what the report printed: the printed number against the printed range, both in the printed unit (decision O5 = B, clinical ruling 23 Dec 2026).
// The normalised value is in the dictionary's unit and must never be compared with these bounds: LDL 3.7 mmol/L with the range "< 4.1" would read High.
import { isPlainNumber } from '../extraction/units.ts';
import { statusOf, type Bound, type Status } from './status.ts';

export interface PrintedRow {
  flag: string | null;
  /** The number as printed, in the printed unit ("3.7"); null, empty or not a plain number means the range cannot decide. */
  valueOriginal: string | null;
  refLow: number | null;
  refHigh: number | null;
  refText?: string | null;
}

export function printedNumber(text: string | null): number | null {
  const s = text === null ? '' : text.trim();
  return s !== '' && isPlainNumber(s) ? Number(s) : null;
}

const SIGNS: Record<string, Bound> = { '<': '<', '<=': '<=', '≤': '<=', '>': '>', '>=': '>=', '≥': '>=' };

/** The printed value for judging: a plain number, or a sign and a number ("<50"). Anything else is null. */
export function printedValue(text: string | null): { value: number; bound: Bound | null } | null {
  const m = /^\s*(<=|>=|≤|≥|<|>)?\s*(\S+)\s*$/.exec(text ?? '');
  const value = m ? printedNumber(m[2]!) : null;
  return value === null ? null : { value, bound: m![1] ? SIGNS[m![1]]! : null };
}

export function printedStatus(r: PrintedRow, onCode?: (code: string) => void): Status {
  const v = printedValue(r.valueOriginal);
  return statusOf({ flag: r.flag, value: v?.value ?? null, bound: v?.bound ?? null, refLow: r.refLow, refHigh: r.refHigh, refText: r.refText ?? null }, onCode);
}
