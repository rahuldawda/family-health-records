// STORY-114: the rules of the correct and reason steps, shared by both apps. Pure: no I/O, nothing logged.
import { markerDictionary } from '../markers/index.ts';
import { isTextResult, ungrouped } from '../extraction/parse.ts';
import { isPlainNumber, normaliseValue, parseUnit, sixDecimals } from '../extraction/units.ts';
import { allowedUnits, validateChange } from '../review/answer.ts';
import config from '../review/review-config.json' with { type: 'json' };
import { SIGN_TYPED, correctedValue, splitSign, type ValueSign } from '../review/sign.ts';

export { correctedValue, sameResult, signChoices, splitSign, type ValueSign } from '../review/sign.ts';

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

/** What a value holds now: the three things that can be corrected. `value` is as printed, a sign included. */
export interface Content { markerCode: string | null; value: string; unit: string }
/** What is typed. `value` is the number only, `sign` the choice beside it (absent: none). `unit` is null until one that fits the test is chosen: never one the person did not pick. */
/** `words`: "Type a word instead" was pressed on a stored number. */
export interface CorrectionFields { markerCode: string | null; value: string; unit: string | null; sign?: ValueSign; words?: true }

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
  p_value_original: string; p_unit_original: string; p_value_normalised: number | null; p_unit_normalised: string | null;
  /** null only for a result in words whose test the dictionary does not know. */
  p_marker_code: string | null;
}
export type CorrectionIssue = 'number' | 'numberOnly' | 'unit' | 'test' | 'nothing' | 'word';
export type CorrectionCheck = { ok: true; body: CorrectionBody } | { ok: false; issue: CorrectionIssue };

const readsAsNumber = (typed: string): boolean => isPlainNumber(ungrouped(typed.trim().replace(/^(?:<=|>=|[≤≥<>])/, '').trim()));
/** Which form the sheet shows: words (no sign, a unit only where one is printed) while what is typed reads as words, and for a stored word until a number is typed. Otherwise the number form. */
export const wordForm = (now: Content, typed: string): boolean => isTextResult(typed.trim()) || (isTextResult(now.value) && !readsAsNumber(typed));

// a unit chosen where the word form shows no choice (none is printed) is not taken
const wordUnit = (now: Content, f: CorrectionFields): string => {
  const chosen = now.unit !== '' && f.unit !== null && (now.markerCode === null || f.markerCode !== now.markerCode || parseUnit(now.unit, now.markerCode) !== f.unit);
  return chosen ? f.unit as string : now.unit;
};
/** What a correction would leave, for "From ... to ...". */
export const afterCorrection = (now: Content, f: CorrectionFields): { value: string; unit: string } => (isTextResult(f.value.trim())
  ? { value: f.value.trim(), unit: wordUnit(now, f) }
  : { value: correctedValue(now.value, f), unit: f.unit ?? '' });

/** STORY-114: a correction to words the parser reads, from a word or a number. No number is drawn or computed from it, and no unit is asked for. */
function checkWords(now: Content, f: CorrectionFields): CorrectionCheck {
  const value = f.value.trim();
  if (value.length > config.maxValueChars) return { ok: false, issue: 'word' };
  const unit = wordUnit(now, f);
  if (f.markerCode === now.markerCode && unit === now.unit && value === now.value) return { ok: false, issue: 'nothing' };
  return { ok: true, body: { p_value_original: value, p_unit_original: unit, p_value_normalised: null, p_unit_normalised: null, p_marker_code: f.markerCode } };
}

/** STORY-114 AC4: no number, a unit that does not fit, or nothing changed: nothing is sent. The same number written another way is no change of the number. */
export function checkCorrection(now: Content, f: CorrectionFields): CorrectionCheck {
  if (isTextResult(f.value.trim())) return checkWords(now, f);
  if (wordForm(now, f.value) || (f.words && !readsAsNumber(f.value))) return { ok: false, issue: 'word' };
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
