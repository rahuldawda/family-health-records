// STORY-125, ADR-014 part 3 and 4: the page that checks a whole report: which rows stand where, what each tick or form saves, and a value that is typed in by hand. Pure: no I/O, nothing logged; what
// is ticked lives in the screen's memory. Nothing here ticks a row: `answerOf` is asked for a row a person ticked.
import { checkCorrection, type CorrectionBody, type CorrectionFields, type CorrectionIssue } from '../corrections/check.ts';
import { doubtOf, type Doubt, type FileHold } from '../extraction/wait-reason.ts';
import { entryOf } from '../extraction/units.ts';
import { ownTestKey, sampleNotKnown } from '../insights/own-tests.ts';
import { ownTestFields, printedNameOf, readTypedRange, validateOwnTest, type OwnTestBody, type OwnTestFields, type OwnTestIssues } from './own-test.ts';
import { cmpValues } from './queue.ts';
import type { ReviewValue } from './types.ts';

/** What the file says about every row of it: a name that is not in the list waits with this reason, and still belongs to "New tests". */
const FILE_WIDE: ReadonlySet<string> = new Set<FileHold>(['two_people', 'two_dates', 'other_sample', 'page_not_certain']);
const noValue = (v: ReviewValue): boolean => (v.valueOriginal ?? '').trim() === '';
const listed = (v: ReviewValue): boolean => v.markerCode !== null && entryOf(v.markerCode) !== undefined;

// ---------- which rows stand where
export interface ReportRows {
  /** "Look closely": what to check on each. `tick` false: there is no number, or no name, to agree with; only the form. */
  closely: { value: ReviewValue; doubt: Doubt; tick: boolean; askSample?: true }[];
  /** "New tests": the app read the row and does not know the name. A tick keeps the printed name, as `ownTestFields(value).name` says it. `askSample`: the paper does not say at this row whether it is blood or
   *  urine, so the person should add it to the name; without it the value makes a trend of its own (or, for a value from before samples were kept, counts as blood). */
  newTests: { value: ReviewValue; tick: boolean; askSample?: true; /** Said too: the file holds two people, two dates, another sample, or a page that may not be this person's. */ doubt?: Doubt }[];
  /** "Read clearly": nothing speaks against the row. `heading`: only the heading above it is not known to the app. Its words must stand above the group, because they may say that the rows are old or somebody else's; these rows come last. */
  clear: { value: ReviewValue; heading?: string }[];
}
/** The waiting values of one report, each in one group, in the order of the paper. */
export function rowsOfReport(values: readonly ReviewValue[]): ReportRows {
  const out: ReportRows = { closely: [], newTests: [], clear: [] };
  for (const value of values.filter((v) => v.status === 'pending').sort(cmpValues)) {
    const tick = answerOf(value, { kind: 'same' }).ok;
    const ask = !listed(value) && sampleNotKnown(printedNameOf(value), value.printedSample) ? { askSample: true as const } : {};
    const fileSays = value.markerCode === null && FILE_WIDE.has(value.waitReason ?? '');
    if ((value.waitReason === 'name_unknown' || fileSays) && !noValue(value)) { out.newTests.push({ value, tick, ...ask, ...(fileSays ? { doubt: 'all' as const } : {}) }); continue; }
    const doubt = noValue(value) ? 'number' : doubtOf(value) ?? (listed(value) ? null : 'name');
    if (doubt === null) out.clear.push({ value, ...(value.waitReason === 'heading_unknown' ? { heading: value.printedHeading!.trim() } : {}) }); else out.closely.push({ value, doubt, tick, ...ask });
  }
  out.clear = [...out.clear.filter((r) => r.heading === undefined), ...out.clear.filter((r) => r.heading !== undefined)];
  return out;
}

// ---------- what a tick or a form saves
/** What the person did with a row. `range` of a listed test is the printed range as typed; absent: not touched. */
export type RowForm = { kind: 'same' } | { kind: 'notResult' } | { kind: 'listed'; fields: CorrectionFields; range?: string } | { kind: 'own'; fields: OwnTestFields };
type Range = { text: string | null; low: number | null; high: number | null };
export type RowAnswer = { id: string; version: number } & ({ kind: 'same' } | { kind: 'notResult' } | { kind: 'change'; body: CorrectionBody; range?: Range } | { kind: 'own'; body: OwnTestBody });
export type RowAnswerKind = RowAnswer['kind'];
/** One word per field. `form`: this row cannot be ticked as it is. */
export interface FormIssues { form?: true; listed?: CorrectionIssue; range?: 'long' | 'reversed'; own?: OwnTestIssues }
export type RowCheck = { ok: true; answer: RowAnswer } | { ok: false; issues: FormIssues };

/** The answer that is sent for a row, or what to put right. A tick on a test the app does not know saves name, value, unit and range as printed. */
export function answerOf(v: ReviewValue, form: RowForm): RowCheck {
  const head = { id: v.id, version: v.version ?? 0 };
  if (form.kind === 'notResult') return { ok: true, answer: { ...head, kind: 'notResult' } };
  if (form.kind === 'same') {
    if (noValue(v)) return { ok: false, issues: { form: true } };
    if (listed(v)) return { ok: true, answer: { ...head, kind: 'same' } };
    const own = validateOwnTest(ownTestFields(v), v);
    return own.ok ? { ok: true, answer: { ...head, kind: 'own', body: own.body } } : { ok: false, issues: { form: true } };
  }
  if (form.kind === 'own') {
    const own = validateOwnTest(form.fields, v);
    return own.ok ? { ok: true, answer: { ...head, kind: 'own', body: own.body } } : { ok: false, issues: { own: own.issues } };
  }
  const check = checkCorrection({ markerCode: v.markerCode, value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '' }, form.fields);
  const unit = check.ok ? check.body.p_unit_original : v.unitOriginal ?? '';
  const typed = form.range === undefined ? null : readTypedRange(form.range, unit, v);
  const issues: FormIssues = { ...(check.ok || check.issue === 'nothing' ? {} : { listed: check.issue }), ...(typed && !typed.ok ? { range: typed.issue } : {}) };
  if (Object.keys(issues).length > 0) return { ok: false, issues };
  const range = typed?.ok && (typed.text !== ((v.refRangeText ?? '').trim() || null) || typed.low !== v.refLow || typed.high !== v.refHigh) ? { range: { text: typed.text, low: typed.low, high: typed.high } } : {};
  if (check.ok) return { ok: true, answer: { ...head, kind: 'change', body: check.body, ...range } };
  // the form was opened and nothing but the range, or nothing at all, was changed
  if (!('range' in range)) return { ok: true, answer: { ...head, kind: 'same' } };
  return { ok: true, answer: { ...head, kind: 'change', body: { p_value_original: v.valueOriginal ?? '', p_unit_original: v.unitOriginal ?? '', p_value_normalised: v.valueNormalised, p_unit_normalised: v.unitNormalised, p_marker_code: v.markerCode }, ...range } };
}

/** The answers of the rows the person ticked or filled in, in the order of the paper. A row whose form is not finished is left out: it is never saved half. */
export function answersOf(values: readonly ReviewValue[], forms: ReadonlyMap<string, RowForm>): RowAnswer[] {
  const out: RowAnswer[] = [];
  for (const v of [...values].sort(cmpValues)) {
    const form = v.status === 'pending' ? forms.get(v.id) : undefined;
    const check = form ? answerOf(v, form) : null;
    if (check?.ok) out.push(check.answer);
  }
  return out;
}

// ---------- what came back
/**
 * One result per answer. `gone`: somebody answered this one already. `invalid`: the server does not take what was typed. `no_answer`: it may or may not have been saved, and sending it again is safe.
 */
export type RowResult = { id: string } & ({ ok: true; version: number } | { ok: false; kind: 'gone' | 'not_allowed' | 'invalid' | 'rate_limited' | 'signed_out' | 'no_answer' | 'failed' });
export interface Tally { saved: string[]; gone: string[]; /** Still ticked: to try again, or to put right. */ kept: string[]; /** Why the first of them was not saved. */ why: Exclude<RowResult, { ok: true }>['kind'] | null }
export function tally(results: readonly RowResult[]): Tally {
  const t: Tally = { saved: [], gone: [], kept: [], why: null };
  for (const r of results) {
    if (r.ok) t.saved.push(r.id); else if (r.kind === 'gone') t.gone.push(r.id); else { t.kept.push(r.id); t.why ??= r.kind; }
  }
  return t;
}

// ---------- a value the app missed, typed in by hand
/** A listed test (with the sign, number and unit of its form) or a test of the person's own; the range as printed, which may be empty. */
export type ReadingForm = { kind: 'listed'; fields: CorrectionFields; range: string } | { kind: 'own'; fields: OwnTestFields };
export interface NewReading {
  p_marker_code: string | null; p_own_test_name: string | null; p_value_original: string; p_unit_original: string; p_value_normalised: number | null; p_unit_normalised: string | null;
  p_ref_range_text: string | null; p_ref_low: number | null; p_ref_high: number | null;
}
/** What is sent for a typed value, or what to put right. Nothing is filled in for the person, and no test is suggested as "nearest". */
export function readingOf(form: ReadingForm): { ok: true; reading: NewReading } | { ok: false; issues: FormIssues } {
  if (form.kind === 'own') {
    const own = validateOwnTest(form.fields);
    // the server works the number out from what was typed
    return own.ok ? { ok: true, reading: { p_marker_code: null, p_value_normalised: null, p_unit_normalised: null, ...own.body } } : { ok: false, issues: { own: own.issues } };
  }
  const check = form.fields.markerCode === null ? { ok: false as const, issue: 'test' as const } : checkCorrection({ markerCode: null, value: '', unit: '' }, form.fields);
  const range = readTypedRange(form.range, check.ok ? check.body.p_unit_original : form.fields.unit ?? '');
  if (!check.ok || !range.ok) return { ok: false, issues: { ...(check.ok ? {} : { listed: check.issue }), ...(range.ok ? {} : { range: range.issue }) } };
  return { ok: true, reading: { p_own_test_name: null, ...check.body, p_ref_range_text: range.text, p_ref_low: range.low, p_ref_high: range.high } };
}
/** The values of this report that are the same test already, for "... is already on this report": the listed test, or the same name for an own test (in any unit, and not when both say another sample). Waiting rows count by what the app read. */
export function alreadyOnReport(values: readonly ReviewValue[], reading: Pick<NewReading, 'p_marker_code' | 'p_own_test_name'>): ReviewValue[] {
  const own = reading.p_own_test_name === null ? null : ownTestKey(reading.p_own_test_name);
  const sameOwn = (v: ReviewValue): boolean => {
    const k = ownTestKey(v.ownTestName ?? printedNameOf(v), v.printedSample);
    return k.name === own?.name && (k.sample === own.sample || own.sample === '');   // a name typed without a sample may be either: the person is asked
  };
  return values.filter((v) => v.status !== 'rejected' && (own === null ? v.markerCode === reading.p_marker_code : v.markerCode === null && sameOwn(v))).sort(cmpValues);
}
/** `gone`: the id is taken by something else than this same value; a new id is needed. */
export type AddAnswer = { ok: true } | { ok: false; kind: Exclude<RowResult, { ok: true }>['kind'] };
