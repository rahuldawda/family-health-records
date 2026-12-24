// STORY-114: the rules of the correct and reason steps, shared by both apps. Pure: no I/O, nothing logged.
import { markerDictionary } from '../markers/index.ts';
import { ungrouped } from '../extraction/parse.ts';
import { normaliseValue, parseUnit, sixDecimals } from '../extraction/units.ts';
import { allowedUnits, validateChange } from '../review/answer.ts';

export const REASON_CODES = ['read_wrong', 'typed_wrong', 'lab_corrected', 'other'] as const;
export type ReasonCode = (typeof REASON_CODES)[number];
/** "Something else": the bounds of the text (contract section 4, inside the database's own check). */
export const REASON_MIN = 3;
export const REASON_MAX = 200;
/** From this length on, "N characters left" is shown; it is announced at this many left and at none. */
export const REASON_COUNT_FROM = 180;

// characters that show nothing (the database's list): a text made only of them is no reason
const UNSEEN = /[\s\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]/g;
/** The text as the server counts it: trimmed, NFC, by code point. */
export const reasonTextOf = (s: string): string => s.normalize('NFC').trim();
export const reasonLength = (s: string): number => [...reasonTextOf(s)].length;

export type ReasonIssue = { kind: 'missing' } | { kind: 'short' } | { kind: 'long'; over: number };
export function reasonIssue(code: ReasonCode | null, text: string): ReasonIssue | null {
  if (code === null) return { kind: 'missing' };
  if (code !== 'other') return null;
  const n = reasonLength(text);
  if (n < REASON_MIN || reasonTextOf(text).replace(UNSEEN, '') === '') return { kind: 'short' };
  return n > REASON_MAX ? { kind: 'long', over: n - REASON_MAX } : null;
}

/** The sign before a result ("< 5"); "" is a plain number. "≤" and "<=" are one. */
export type ValueSign = '' | '<' | '<=' | '>' | '>=';
const SIGN_ORDER: readonly ValueSign[] = ['', '<', '<=', '>', '>='];
/** Whatever in a typed number belongs in the sign's own field. */
const SIGN_TYPED = /[<>≤≥]/;

/** A printed value as its sign and its number; `printed` is the sign as the paper wrote it. A text that is not a sign and a number is all "number". */
export function splitSign(text: string): { sign: ValueSign; printed: string; number: string } {
  const s = text.trim();
  const printed = /^(?:<=|>=|[≤≥<>])/.exec(s)?.[0] ?? '';
  const number = s.slice(printed.length).trim();
  // split off whatever number follows the sign, readable or not: the check below refuses one that is not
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

/** What a value holds now: the three things that can be corrected. `value` is as printed, a sign included. */
export interface Content { markerCode: string | null; value: string; unit: string }
/** What is typed. `value` is the number only, `sign` the choice beside it (absent: none). `unit` is null until one that fits the test is chosen: never one the person did not pick. */
export interface CorrectionFields { markerCode: string | null; value: string; unit: string | null; sign?: ValueSign }

/** The fields start with the current content. A unit the dictionary does not list for the test is left for the person to choose. */
export function startFields(now: Content): CorrectionFields {
  const { sign, number } = splitSign(now.value);
  return { markerCode: now.markerCode, value: number, unit: now.markerCode ? parseUnit(now.unit, now.markerCode) : null, ...(sign ? { sign } : {}) };
}
/** Another test: the unit is kept when the test allows it, and otherwise asked again. */
export function withTest(f: CorrectionFields, markerCode: string, currentUnit: string): CorrectionFields {
  return { ...f, markerCode, unit: parseUnit(f.unit ?? currentUnit, markerCode) };
}

export interface CorrectionBody {
  p_value_original: string; p_unit_original: string; p_value_normalised: number | null; p_unit_normalised: string | null; p_marker_code: string;
}
export type CorrectionIssue = 'number' | 'numberOnly' | 'unit' | 'test' | 'nothing';
export type CorrectionCheck = { ok: true; body: CorrectionBody } | { ok: false; issue: CorrectionIssue };

/** The value as the fields make it: as printed when neither the sign nor the number changed; else the sign (as printed, when it was not touched) and the number, with no space. */
export function correctedValue(now: string, f: Pick<CorrectionFields, 'value' | 'sign'>): string {
  const before = splitSign(now);
  const sign = f.sign ?? '';
  const number = f.value.trim();
  const sameNumber = before.number.trim() !== '' && Number(ungrouped(before.number)) === Number(ungrouped(number));
  if (sign === before.sign && sameNumber) return now;
  return `${sign === before.sign ? before.printed : sign}${number}`;
}

/** STORY-114 AC4: no number, a unit that does not fit, or nothing changed: nothing is sent. The same number written another way is no change of the number. */
export function checkCorrection(now: Content, f: CorrectionFields): CorrectionCheck {
  if (SIGN_TYPED.test(f.value)) return { ok: false, issue: 'numberOnly' };
  // commas are read by the report parser's rule; what is stored is what was typed
  const typed = f.value.trim();
  const checked = validateChange({ markerCode: f.markerCode, value: ungrouped(typed), unit: f.unit ?? '' });
  const unitless = f.unit === null && f.markerCode !== null && allowedUnits(f.markerCode).length > 0;
  if (!checked.ok) return { ok: false, issue: checked.messageKey === 'review.change.number' ? 'number' : checked.messageKey === 'review.change.test' ? 'test' : 'unit' };
  if (unitless) return { ok: false, issue: 'unit' };
  const markerCode = f.markerCode as string;
  const sameTest = markerCode === now.markerCode;
  const sameUnit = sameTest && now.markerCode !== null && parseUnit(now.unit, now.markerCode) === checked.unit;
  const value = correctedValue(now.value, { value: typed, sign: f.sign });
  if (sameTest && sameUnit && value === now.value) return { ok: false, issue: 'nothing' };
  // a unit that was not touched is sent as it is printed
  const unit = sameUnit ? now.unit : checked.unit;
  // a result with a sign has no number to draw or compute with (as the parser stores it)
  if (f.sign) return { ok: true, body: { p_value_original: value, p_unit_original: unit, p_value_normalised: null, p_unit_normalised: null, p_marker_code: markerCode } };
  const n = normaliseValue({ markerCode, value: checked.value, unit: checked.unit });
  if (n.value_normalised === null || n.unit_normalised === null) return { ok: false, issue: 'unit' };
  return { ok: true, body: { p_value_original: value, p_unit_original: unit, p_value_normalised: sixDecimals(n.value_normalised), p_unit_normalised: n.unit_normalised, p_marker_code: markerCode } };
}

export interface TestOption { code: string; name: string }
const TESTS = markerDictionary.entries.map((e) => {
  const extra = e as { synonyms?: string[]; abbreviations?: string[] };
  return { code: e.code, name: e.name, hay: [e.name, ...(extra.synonyms ?? []), ...(extra.abbreviations ?? [])].join(' ').toLowerCase() };
});
/** The list of tests of the unreadable-row screen (VR-4): by name, synonym or abbreviation; at most 30. Nothing typed, nothing listed. */
export function testOptions(query: string): TestOption[] {
  const q = query.trim().toLowerCase();
  return q === '' ? [] : TESTS.filter((t) => t.hay.includes(q)).slice(0, 30).map(({ code, name }) => ({ code, name }));
}
