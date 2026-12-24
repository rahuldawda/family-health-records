// S5-A11 (STORY-014 AC2, AC3, AC8): the body of each write, the check of what the person types, and the meaning of each answer of the server (contract section 8).
// Business rules only: no I/O. The bodies hold exactly the columns S5-A10 grants; `raw_text`, `origin`, `confidence`, `bbox` and `page_no` are never sent.
import { ungrouped } from '../extraction/parse.ts';
import config from './review-config.json' with { type: 'json' };
import { entryOf, foldUnit, isPlainNumber, normaliseValue, parseUnit, sixDecimals } from '../extraction/units.ts';
import { SIGN_TYPED, correctedValue, splitSign, type ValueSign } from './sign.ts';
import type { AnswerKind } from './types.ts';

export type ChangeInput = { markerCode: string | null; value: string; unit: string };
export type ChangeCheck = { ok: true; value: string; unit: string } | { ok: false; messageKey: 'review.change.number' | 'review.change.unitMismatch' | 'review.change.test' };

/** The units the dictionary lists for a test (as the dictionary spells them). Empty for an unknown test. */
export function allowedUnits(markerCode: string | null | undefined): string[] {
  const e = markerCode ? entryOf(markerCode) : undefined;
  if (!e) return [];
  return [...new Set(e.accepted_units.map((u) => u.unit))];
}

/** Control and direction characters are removed as typed or pasted. */
// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;
export const cleanTyped = (s: string): string => s.replace(BAD, '');

const MAX_ABS = 1e15;
/** What the person typed: a plain number with a decimal point, no more than the server's bounds. A refusal carries a message key only. */
export function validateChange(input: ChangeInput): ChangeCheck {
  const text = typeof input.value === 'string' ? input.value : '';
  if (text === '' || text !== text.trim() || text.length > config.maxValueChars || !isPlainNumber(text) || !Number.isFinite(Number(text)) || Math.abs(Number(text)) >= MAX_ABS) return { ok: false, messageKey: 'review.change.number' };
  const dot = text.indexOf('.');
  if (dot >= 0 && text.length - dot - 1 > 6) return { ok: false, messageKey: 'review.change.number' };
  if (!input.markerCode || !entryOf(input.markerCode)) return { ok: false, messageKey: 'review.change.test' };
  const unit = parseUnit(typeof input.unit === 'string' ? input.unit : '', input.markerCode);
  if (unit === null) return { ok: false, messageKey: 'review.change.unitMismatch' };
  return { ok: true, value: text, unit };
}

export type AnswerBody = Record<string, string | number | null>;
/** `value` is the number only; `sign` the choice beside it (absent or "": none). `printed` is the value as it is stored, so that a sign keeps the form the paper gave it. */
export interface ChangeFields { markerCode?: string | null; value: string; unit: string; sign?: ValueSign | undefined; printed?: string | null | undefined }

/** A sign typed or pasted into the number belongs in the sign's own field. */
export const hasSign = (value: string): boolean => SIGN_TYPED.test(value);

/** The one PATCH body for an answer. A change or an unreadable row must have passed `validateChange`; a body that cannot be made is null. */
export function answerPatch(kind: 'matches' | 'notResult'): AnswerBody;
export function answerPatch(kind: 'change' | 'unreadable', fields: ChangeFields & { markerCode: string }): AnswerBody | null;
export function answerPatch(kind: AnswerKind, fields?: ChangeFields): AnswerBody | null {
  if (kind === 'matches') return { verification_status: 'confirmed' };
  if (kind === 'notResult') return { verification_status: 'rejected' };
  if (!fields || !fields.markerCode) return null;
  // commas are read by the report parser's rule; what is stored is what was typed
  const check = validateChange({ markerCode: fields.markerCode, value: ungrouped(fields.value), unit: fields.unit });
  if (!check.ok) return null;
  const sign = fields.sign ?? '';
  const printed = fields.printed ?? '';
  const value = sign || splitSign(printed).sign ? correctedValue(printed, { value: fields.value, sign }) : fields.value;
  // a result with a sign has no number to draw or compute with (as the parser stores it)
  const n = sign ? null : normaliseValue({ markerCode: fields.markerCode, value: check.value, unit: check.unit });
  if (n && (n.value_normalised === null || n.unit_normalised === null)) return null;
  const body: AnswerBody = { value_original: value, unit_original: check.unit, value_normalised: n ? sixDecimals(n.value_normalised!) : null, unit_normalised: n ? n.unit_normalised : null, verification_status: 'confirmed' };
  if (kind === 'unreadable') body.marker_code = fields.markerCode;
  return body;
}

/** A unit as the dictionary would fold it (letter case, spaces, micro sign). */
export const sameUnit = (a: string, b: string): boolean => foldUnit(a) === foldUnit(b);

// ---------- what the server said
export type ServerAnswer =
  | { ok: true }
  | { ok: false; kind: 'invalid_transition' | 'not_allowed' | 'invalid_value' | 'rate_limited' | 'network' | 'server' };

export type Screen = 'next' | 'gone' | 'refused' | 'field' | 'limit' | 'error' | 'recheck';
export interface Outcome {
  /** What the person sees. `recheck`: read the value again first (42501): not waiting any more -> `gone`; still waiting after a role change -> `refused`. */
  screen: Screen;
  /** The id of the catalogue words shown, when there are any. */
  wordsKey: 'review.gone' | 'review.refused' | 'review.change.number' | 'review.limit' | 'review.saveFailed' | null;
}

/** Contract section 8, one row per answer. */
export function outcomeOf(a: ServerAnswer): Outcome {
  if (a.ok) return { screen: 'next', wordsKey: null };
  switch (a.kind) {
    case 'invalid_transition': return { screen: 'recheck', wordsKey: 'review.gone' };
    case 'not_allowed': return { screen: 'recheck', wordsKey: 'review.gone' };
    case 'invalid_value': return { screen: 'field', wordsKey: 'review.change.number' };
    case 'rate_limited': return { screen: 'limit', wordsKey: 'review.limit' };
    default: return { screen: 'error', wordsKey: 'review.saveFailed' };
  }
}

/** After the re-read of a value that got 42501: gone, or (a role change) refused. `stillWaiting` is whether the value is still `pending` and its report still live. */
export function afterRecheck(stillWaiting: boolean, kind: 'invalid_transition' | 'not_allowed'): 'gone' | 'refused' {
  return kind === 'not_allowed' && stillWaiting ? 'refused' : 'gone';
}
