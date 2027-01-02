// STORY-114: the one sheet "value -> correct -> why", as a store both apps draw. What is typed and what was read are held in memory only; `dispose` forgets them.
// Lost answers follow STORY-051: with no answer the value is read again and what is there is shown; when that cannot be done, nothing is claimed either way.
import { ownTestFields, validateOwnTest, type OwnTestFields, type OwnTestIssues } from '../review/own-test.ts';
import type { CorrectionAnswer, CorrectionRequest, CorrectionsApi, CorrectionValue, OwnTestRequest } from './api.ts';
import { ungrouped } from '../extraction/parse.ts';
import { afterCorrection, checkCorrection, reasonIssue, reasonTextOf, sameResult, signChoices, startFields, withTest, wordForm, type Content, type CorrectionBody, type CorrectionFields, type CorrectionIssue, type ReasonCode, type ReasonIssue, type ValueSign } from './check.ts';

export type CorrectionStep = 'value' | 'edit' | 'test' | 'why';
export type CorrectionProblem =
  /** The server refused, or the read-back shows no change: "We could not save. Nothing was changed." */
  | 'failed'
  /** No answer and no read-back: nothing is claimed. */
  | 'unsure'
  /** Someone else changed it; `value` is what it is now. */
  | 'conflict'
  /** An earlier try of this person's own had been saved; what is typed now is not. */
  | 'earlier'
  | 'limit'
  /** The role changed: the button goes. */
  | 'refused';

export interface CorrectionState {
  status: 'loading' | 'ready' | 'gone' | 'error' | 'offline';
  value: CorrectionValue | null;
  step: CorrectionStep;
  fields: CorrectionFields;
  /** STORY-125: the form of a test that is not in the list is open, with what is typed there; null: the form of a listed test (`fields`). */
  own?: OwnTestFields | null;
  ownIssues?: OwnTestIssues;
  /** The signs to choose from (see `signChoices`). */
  signs: ValueSign[];
  fieldIssue: CorrectionIssue | null;
  reasonCode: ReasonCode | null;
  reasonText: string;
  reasonIssue: ReasonIssue | null;
  saving: boolean;
  problem: CorrectionProblem | null;
  /** "Value corrected." is shown. */
  done: boolean;
  /** Counts up with every change that was found saved: the screens behind read again. */
  saved: number;
  /** Counts up whenever focus should go to the title of the step, or to the first field in error. */
  focusSeq: number;
}

/** `saveOwnTest` may be missing in a test double; the form of an own test then says "could not save". */
export interface CorrectionDeps { api: Omit<CorrectionsApi, 'saveOwnTest'> & Partial<Pick<CorrectionsApi, 'saveOwnTest'>>; token: () => Promise<string | null> }

const EMPTY: CorrectionFields = { markerCode: null, value: '', unit: null };
export const contentOf = (v: CorrectionValue): Content => ({ markerCode: v.markerCode, value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '' });
type Sent = CorrectionRequest | OwnTestRequest;
const isOwn = (r: Sent): r is OwnTestRequest => 'p_own_test_name' in r;
const same = (v: CorrectionValue, r: Sent): boolean => (isOwn(r)
  ? v.ownTestName === r.p_own_test_name && v.valueOriginal === r.p_value_original && (v.unitOriginal ?? '') === r.p_unit_original && v.refRangeText === r.p_ref_range_text
  : v.markerCode === r.p_marker_code && v.valueOriginal === r.p_value_original && (v.unitOriginal ?? '') === r.p_unit_original);

export function createCorrection(deps: CorrectionDeps) {
  const initial = (saved = 0, focusSeq = 0): CorrectionState => ({ status: 'loading', value: null, step: 'value', fields: EMPTY, own: null, ownIssues: {}, signs: [], fieldIssue: null, reasonCode: null, reasonText: '', reasonIssue: null, saving: false, problem: null, done: false, saved, focusSeq });
  let state = initial();
  let valueId = '';
  let ticket = 0;
  /** Requests of this sheet that had no answer: one of them may be what the value holds now. */
  let unanswered: Sent[] = [];
  const listeners = new Set<() => void>();
  const set = (p: Partial<CorrectionState>): void => { state = { ...state, ...p }; for (const l of [...listeners]) l(); };
  const move = (p: Partial<CorrectionState>): void => set({ ...p, focusSeq: state.focusSeq + 1 });

  /** A sign-in that cannot be read or renewed counts as none: nothing is sent, and the sheet says so. It must never stay on "Saving...", where Back is off. */
  const tokenOrNull = async (): Promise<string | null> => { try { return await deps.token(); } catch { return null; } };

  async function read(): Promise<void> {
    const mine = ++ticket;
    set({ status: 'loading' });
    const token = await tokenOrNull();
    const r = token ? await deps.api.read(token, valueId) : null;
    if (mine !== ticket) return;
    if (r?.ok) set({ status: 'ready', value: r.value });
    else set({ status: r?.code === 'gone' ? 'gone' : r?.code === 'offline' ? 'offline' : 'error', value: null });
  }

  function done(value: CorrectionValue): void {
    unanswered = [];
    move({ status: 'ready', value, step: 'value', saving: false, problem: null, done: true, reasonCode: null, reasonText: '', fields: EMPTY, own: null, ownIssues: {}, saved: state.saved + 1 });
  }

  /** No answer, or "changed meanwhile": what is there now decides what is said. */
  async function readBack(mine: number, token: string, req: Sent, answered: boolean): Promise<void> {
    const r = await deps.api.read(token, req.p_value_id);
    if (mine !== ticket) return;
    if (!r.ok) {
      if (r.code === 'gone') { move({ status: 'gone', value: null, saving: false }); return; }
      if (!answered) unanswered.push(req);
      move({ saving: false, problem: 'unsure' });
      return;
    }
    const now = r.value;
    const moved = now.version !== req.p_expected_version;
    if (moved && same(now, req)) { done(now); return; }
    if (!moved) { if (!answered) unanswered.push(req); move({ value: now, saving: false, problem: 'failed' }); return; }
    const earlier = unanswered.some((u) => same(now, u));
    unanswered = [];
    move({ value: now, step: 'edit', saving: false, problem: earlier ? 'earlier' : 'conflict', ...(earlier ? { saved: state.saved + 1 } : {}) });
  }

  return {
    state: (): CorrectionState => state,
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
    /** Opens the sheet on one value. */
    open(id: string): Promise<void> {
      valueId = id; unanswered = [];
      state = initial(state.saved, state.focusSeq);
      return read();
    },
    retry: read,
    /** "Correct this value": the fields start with the current content. */
    edit(): void {
      if (!state.value) return;
      move({ step: 'edit', own: state.value.ownTestName && !state.value.markerCode ? ownTestFields(state.value) : null, ownIssues: {}, fields: startFields(contentOf(state.value)), signs: signChoices(contentOf(state.value).value, state.signs), fieldIssue: null, problem: null, done: false, reasonCode: null, reasonText: '', reasonIssue: null });
    },
    /** STORY-125: "Keep the name on the paper": the form of a test that is not in the list. What was typed for the value and the unit is kept. */
    editOwn(name?: string): void {
      const v = state.value;
      if (!v) return;
      const from = state.own ?? { ...ownTestFields(v), ...(state.step === 'edit' || state.step === 'test' ? { value: afterCorrection(contentOf(v), state.fields).value, unit: state.fields.unit ?? v.unitOriginal ?? '' } : {}) };
      move({ step: 'edit', own: { ...from, ...(name === undefined ? {} : { name }) }, ownIssues: {}, fieldIssue: null, problem: null, done: false });
    },
    setOwn(typed: Partial<OwnTestFields>): void { if (state.own) set({ own: { ...state.own, ...typed }, ownIssues: {} }); },
    setValue(value: string): void { set({ fields: { ...state.fields, value }, fieldIssue: null }); },
    /** "Type a word instead": what is typed is kept. */
    typeWords(): void { set({ fields: { ...state.fields, words: true }, fieldIssue: null }); },
    setSign(sign: ValueSign): void { set({ fields: { ...state.fields, sign }, fieldIssue: null }); },
    setUnit(unit: string | null): void { set({ fields: { ...state.fields, unit }, fieldIssue: null }); },
    openTests(): void { move({ step: 'test' }); },
    /** A test of the list. From the form of an own test, the value and the unit typed there are kept. */
    chooseTest(markerCode: string): void {
      const from = state.own ? { ...startFields({ markerCode: null, value: state.own.value, unit: state.own.unit }), unit: state.own.unit } : state.fields;
      move({ step: 'edit', own: null, ownIssues: {}, fields: withTest(from, markerCode, state.own?.unit ?? state.value?.unitOriginal ?? ''), fieldIssue: null });
    },
    /** "Next": the checks of the fields; nothing is sent. */
    next(): boolean {
      if (!state.value) return false;
      if (state.own) {
        const o = validateOwnTest(state.own, state.value);
        if (!o.ok) { move({ ownIssues: o.issues }); return false; }
      } else {
        const c = checkCorrection(contentOf(state.value), state.fields);
        if (!c.ok) { move({ fieldIssue: c.issue }); return false; }
      }
      move({ step: 'why', fieldIssue: null, reasonIssue: null, problem: null });
      return true;
    },
    setReason(reasonCode: ReasonCode): void { set({ reasonCode, reasonIssue: null }); },
    setReasonText(reasonText: string): void { set({ reasonText, reasonIssue: null }); },
    /** One step back inside the sheet; false on the value itself, where Back closes the sheet. Nothing typed is lost between "correct" and "why". */
    back(): boolean {
      if (state.saving) return true;
      if (state.step === 'why' || state.step === 'test') { move({ step: 'edit', problem: null }); return true; }
      if (state.step === 'edit') { move({ step: 'value', problem: null, fieldIssue: null }); return true; }
      return false;
    },
    async save(): Promise<void> {
      const v = state.value;
      if (!v || state.saving) return;
      const o = state.own ? validateOwnTest(state.own, v) : null;
      if (o && !o.ok) { move({ step: 'edit', ownIssues: o.issues }); return; }
      const c = o ? null : checkCorrection(contentOf(v), state.fields);
      if (c && !c.ok) { move({ step: 'edit', fieldIssue: c.issue }); return; }
      const issue = reasonIssue(state.reasonCode, state.reasonText);
      if (issue || !state.reasonCode) { move({ reasonIssue: issue }); return; }
      const head = { p_value_id: v.id, p_expected_version: v.version, p_reason_code: state.reasonCode, p_reason: state.reasonCode === 'other' ? reasonTextOf(state.reasonText) : null };
      const req: Sent = o?.ok ? { ...head, ...o.body } : { ...head, ...(c as { body: CorrectionBody }).body };
      const mine = ++ticket;
      set({ saving: true, problem: null, reasonIssue: null });
      const token = await tokenOrNull();
      if (mine !== ticket) return;
      if (!token) { move({ saving: false, problem: 'failed' }); return; } // nothing was sent
      const a: CorrectionAnswer = !isOwn(req) ? await deps.api.correct(token, req) : deps.api.saveOwnTest ? await deps.api.saveOwnTest(token, req) : { ok: false, kind: 'invalid_transition' };
      if (mine !== ticket) return;
      if (a.ok) {
        const r = await deps.api.read(token, v.id);
        if (mine !== ticket) return;
        // saved, whatever the read says: what was sent is shown when it cannot be read again
        const now = { ...v, version: a.version, status: 'confirmed' as const, valueOriginal: req.p_value_original, unitOriginal: req.p_unit_original, flag: sameResult(v.valueOriginal ?? '', req.p_value_original) ? v.flag : null };
        const number = Number(ungrouped(req.p_value_original));
        done(r.ok ? r.value : isOwn(req)
          ? { ...now, markerCode: null, ownTestName: req.p_own_test_name, refRangeText: req.p_ref_range_text, refLow: req.p_ref_low, refHigh: req.p_ref_high, valueNormalised: Number.isFinite(number) ? number : null, unitNormalised: Number.isFinite(number) ? req.p_unit_original : null }
          : { ...now, markerCode: req.p_marker_code, ownTestName: null, valueNormalised: req.p_value_normalised, unitNormalised: req.p_unit_normalised });
        return;
      }
      switch (a.kind) {
        case 'no_answer': return readBack(mine, token, req, false);
        case 'changed_meanwhile': return readBack(mine, token, req, true);
        case 'rate_limited': move({ saving: false, problem: 'limit' }); return;
        case 'not_allowed': move({ step: 'value', saving: false, problem: 'refused' }); return;
        case 'invalid_value': move({ step: 'edit', saving: false, ...(isOwn(req) ? { ownIssues: { value: 'number' as const } } : {}), fieldIssue: isOwn(req) ? null : wordForm(contentOf(v), state.fields.value) ? 'word' : 'number' }); return;
        default: move({ saving: false, problem: 'failed' });
      }
    },
    /** Closing, sign-out, another person: everything read and typed is forgotten. */
    dispose(): void { ticket++; unanswered = []; state = initial(state.saved, state.focusSeq); for (const l of [...listeners]) l(); },
  };
}
export type CorrectionStore = ReturnType<typeof createCorrection>;
