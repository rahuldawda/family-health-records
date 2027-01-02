// STORY-127: the one form of a row: "Keep the name on the paper" or "Choose a test from the list", with value, unit and range as the paper prints them. What is typed here becomes a `RowForm` (answer-many.ts) or a
// `ReadingForm`. Pure: nothing is logged, no test is ever suggested as "nearest", and choosing a test empties no field.
import { allowedUnits } from './answer.ts';
import { splitSign } from './sign.ts';
import { entryOf, parseUnit } from '../extraction/units.ts';
import { answerOf, readingOf, type FormIssues, type NewReading, type RowForm } from './answer-many.ts';
import { sampleNotKnown } from '../insights/own-tests.ts';
import { knownTestsNamed, ownTestFields, printedNameOf } from './own-test.ts';
import type { ReviewValue } from './types.ts';

/** `value` holds its sign, if any ("<0.5"). `name` is used with 'own', `markerCode` with 'listed'; both are kept while the person changes their mind. */
export interface PaperForm { use: 'own' | 'listed'; name: string; markerCode: string | null; value: string; unit: string; range: string }
/** What is missing on the row, which is the title of its form. */
export type FormTitle = 'test' | 'number' | 'nothing' | 'fix';

const listed = (code: string | null): boolean => code !== null && entryOf(code) !== undefined;
/** The form as it opens: what the app read, or what the person typed there before (`made`). */
export function paperForm(v: ReviewValue, made?: RowForm): PaperForm {
  const own = ownTestFields(v);
  const start: PaperForm = { use: listed(v.markerCode) ? 'listed' : 'own', name: own.name, markerCode: listed(v.markerCode) ? v.markerCode : null, value: own.value, unit: own.unit, range: own.range };
  if (made?.kind === 'own') return { ...start, ...made.fields, use: 'own' };
  if (made?.kind === 'listed') return { ...start, use: 'listed', markerCode: made.fields.markerCode, value: `${made.fields.sign ?? ''}${made.fields.value}`, unit: made.fields.unit ?? start.unit, range: made.range ?? start.range };
  return start;
}
/** True while nobody can say which sample the row is from: the paper does not, and the name as it stands does not either. A test of the list has its own sample. */
export const asksSample = (v: ReviewValue, f: Pick<PaperForm, 'use' | 'name'>): boolean => f.use === 'own' && sampleNotKnown(f.name, v.printedSample);
/** An empty form, for a value the app missed. */
export const EMPTY_FORM: PaperForm = { use: 'own', name: '', markerCode: null, value: '', unit: '', range: '' };

export function formTitle(v: ReviewValue): FormTitle {
  const named = listed(v.markerCode) || ((v.ownTestName ?? '').trim() || printedNameOf(v)) !== '';
  const number = (v.valueOriginal ?? '').trim() !== '';
  if (!number) return named ? 'number' : 'nothing';
  return listed(v.markerCode) ? 'fix' : 'test';
}

/** The units to choose from for a listed test, with what the paper prints first when the test does not take it: it is shown, never dropped. An own test has none: its unit is free text. */
export function unitChoices(f: PaperForm): { units: string[]; chosen: string } {
  const units = f.markerCode === null ? [] : allowedUnits(f.markerCode);
  const fits = f.markerCode === null ? null : parseUnit(f.unit, f.markerCode);
  if (fits !== null) return { units: units.includes(fits) ? units : [fits, ...units], chosen: fits };
  return { units: f.unit.trim() === '' ? units : [f.unit, ...units], chosen: f.unit };
}

const ownFields = (f: PaperForm) => ({ name: f.name, value: f.value, unit: f.unit, range: f.range });
function listedFields(f: PaperForm) {
  const { sign, number } = splitSign(f.value);
  return { markerCode: f.markerCode, value: number, unit: f.markerCode === null ? null : parseUnit(f.unit, f.markerCode), ...(sign ? { sign } : {}) };
}
export const rowFormOf = (f: PaperForm): RowForm => (f.use === 'own' ? { kind: 'own', fields: ownFields(f) } : { kind: 'listed', fields: listedFields(f), range: f.range });

/** One word per field of the form, the same for both kinds of test. */
export interface FieldIssues { name?: 'missing' | 'long'; test?: true; value?: 'missing' | 'number'; unit?: 'fit' | 'number' | 'long'; range?: 'reversed' | 'long' }
function fieldIssues(f: PaperForm, i: FormIssues): FieldIssues {
  const out: FieldIssues = {};
  const own = i.own ?? {};
  if (own.name) out.name = own.name;
  if (own.unit) out.unit = own.unit;
  if (own.value) out.value = own.value;
  const range = own.range ?? i.range;
  if (range) out.range = range;
  if (i.listed === 'test') out.test = true;
  else if (i.listed === 'unit') out.unit = 'fit';
  else if (i.listed && i.listed !== 'nothing') out.value = f.value.trim() === '' ? 'missing' : 'number';
  return out;
}
/** What to put right before "Done", or the form that is ready. */
export function checkForm(v: ReviewValue, f: PaperForm): { ok: true; form: RowForm } | { ok: false; issues: FieldIssues } {
  const start = paperForm(v);
  const same = (Object.keys(start) as (keyof PaperForm)[]).every((k) => start[k] === f[k]);
  // nothing was changed: the row says what the paper says, in whatever unit that is
  if (same && answerOf(v, { kind: 'same' }).ok) return { ok: true, form: { kind: 'same' } };
  const form = rowFormOf(f);
  const c = answerOf(v, form);
  return c.ok ? { ok: true, form } : { ok: false, issues: fieldIssues(f, c.issues) };
}
/** STORY-127, "Add a missing value": a name that is in the list word for word has its own units and range rules, so the person is asked to choose it; it is never chosen for them. */
export function checkReading(f: PaperForm): { ok: true; reading: NewReading } | { ok: false; issues: FieldIssues } {
  const c = readingOf(f.use === 'own' ? { kind: 'own', fields: ownFields(f) } : { kind: 'listed', fields: listedFields(f), range: f.range });
  const known = f.use === 'own' && knownTestsNamed(f.name).length > 0;
  if (c.ok && !known) return c;
  return { ok: false, issues: { ...(c.ok ? {} : fieldIssues(f, c.issues)), ...(known ? { test: true } : {}) } };
}
/** What a row shows after "Done": the name, value, unit and range the person left. */
export function shownForm(v: ReviewValue, form: RowForm | undefined): { markerCode: string | null; ownTestName: string | null; value: string; unit: string; range: string } {
  const f = paperForm(v, form);
  return f.use === 'own' ? { markerCode: null, ownTestName: f.name.trim(), value: f.value.trim(), unit: f.unit.trim(), range: f.range.trim() } : { markerCode: f.markerCode, ownTestName: null, value: f.value.trim(), unit: unitChoices(f).chosen, range: f.range.trim() };
}
