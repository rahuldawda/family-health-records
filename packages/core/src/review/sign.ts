// STORY-114 and STORY-014 (OD-037; design-manager, 23 Dec 2026): a result with a sign ("< 5") is corrected as two fields, the sign and the number. Pure: nothing is logged.
import { ungrouped } from '../extraction/parse.ts';

/** The sign before a result ("< 5"); "" is a plain number. "≤" and "<=" are one. */
export type ValueSign = '' | '<' | '<=' | '>' | '>=';
const SIGN_ORDER: readonly ValueSign[] = ['', '<', '<=', '>', '>='];
/** Whatever in a typed number belongs in the sign's own field. */
export const SIGN_TYPED = /[<>≤≥]/;

/** A printed value as its sign and its number; `printed` is the sign as the paper wrote it. A text that is not a sign and a number is all "number". */
export function splitSign(text: string): { sign: ValueSign; printed: string; number: string } {
  const s = text.trim();
  const printed = /^(?:<=|>=|[≤≥<>])/.exec(s)?.[0] ?? '';
  const number = s.slice(printed.length).trim();
  // split off whatever number follows the sign, readable or not: the check refuses one that is not
  if (!printed || !/^[-.]?\d[\d.,]*$/.test(number)) return { sign: '', printed: '', number: text };
  return { sign: printed === '≤' ? '<=' : printed === '≥' ? '>=' : (printed as ValueSign), printed, number };
}

/** The signs to choose from: "or equal" is offered only when the stored value has it, and stays offered while the sheet is open (`before`). */
export function signChoices(stored: string, before: readonly ValueSign[] = []): ValueSign[] {
  const has = splitSign(stored).sign;
  return SIGN_ORDER.filter((s) => s === '' || s === '<' || s === '>' || s === has || before.includes(s));
}

/** The same result: the same sign and the same number, however they are written. */
export function sameResult(a: string, b: string): boolean {
  const x = splitSign(a); const y = splitSign(b);
  return x.sign === y.sign && x.number.trim() !== '' && Number(ungrouped(x.number)) === Number(ungrouped(y.number));
}

/** The value as the fields make it: as printed when neither the sign nor the number changed; else the sign (as printed, when it was not touched) and the number, with no space. */
export function correctedValue(now: string, f: { value: string; sign?: ValueSign | undefined }): string {
  const before = splitSign(now);
  const sign = f.sign ?? '';
  const number = f.value.trim();
  const sameNumber = before.number.trim() !== '' && Number(ungrouped(before.number)) === Number(ungrouped(number));
  if (sign === before.sign && sameNumber) return now;
  return `${sign === before.sign ? before.printed : sign}${number}`;
}
