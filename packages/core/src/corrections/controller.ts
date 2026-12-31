// STORY-114: the one sheet "value -> correct -> why", as a store both apps draw. What is typed and what was read are held in memory only; `dispose` forgets them.
// Lost answers follow STORY-051: with no answer the value is read again and what is there is shown; when that cannot be done, nothing is claimed either way.
import type { CorrectionRequest, CorrectionsApi, CorrectionValue } from './api.ts';
import { checkCorrection, reasonIssue, reasonTextOf, sameResult, signChoices, startFields, withTest, wordForm, type Content, type CorrectionFields, type CorrectionIssue, type ReasonCode, type ReasonIssue, type ValueSign } from './check.ts';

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

export interface CorrectionDeps { api: CorrectionsApi; token: () => Promise<string | null> }

const EMPTY: CorrectionFields = { markerCode: null, value: '', unit: null };
export const contentOf = (v: CorrectionValue): Content => ({ markerCode: v.markerCode, value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '' });
const same = (v: CorrectionValue, r: CorrectionRequest): boolean => v.markerCode === r.p_marker_code && v.valueOriginal === r.p_value_original && (v.unitOriginal ?? '') === r.p_unit_original;

export function createCorrection(deps: CorrectionDeps) {
  const initial = (saved = 0, focusSeq = 0): CorrectionState => ({ status: 'loading', value: null, step: 'value', fields: EMPTY, signs: [], fieldIssue: null, reasonCode: null, reasonText: '', reasonIssue: null, saving: false, problem: null, done: false, saved, focusSeq });
  let state = initial();
  let valueId = '';
  let ticket = 0;
  /** Requests of this sheet that had no answer: one of them may be what the value holds now. */
  let unanswered: CorrectionRequest[] = [];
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
    move({ status: 'ready', value, step: 'value', saving: false, problem: null, done: true, reasonCode: null, reasonText: '', fields: EMPTY, saved: state.saved + 1 });
  }

  /** No answer, or "changed meanwhile": what is there now decides what is said. */
  async function readBack(mine: number, token: string, req: CorrectionRequest, answered: boolean): Promise<void> {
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
      move({ step: 'edit', fields: startFields(contentOf(state.value)), signs: signChoices(contentOf(state.value).value, state.signs), fieldIssue: null, problem: null, done: false, reasonCode: null, reasonText: '', reasonIssue: null });
    },
    setValue(value: string): void { set({ fields: { ...state.fields, value }, fieldIssue: null }); },
    /** "Type a word instead": what is typed is kept. */
    typeWords(): void { set({ fields: { ...state.fields, words: true }, fieldIssue: null }); },
    setSign(sign: ValueSign): void { set({ fields: { ...state.fields, sign }, fieldIssue: null }); },
    setUnit(unit: string | null): void { set({ fields: { ...state.fields, unit }, fieldIssue: null }); },
    openTests(): void { move({ step: 'test' }); },
    chooseTest(markerCode: string): void { move({ step: 'edit', fields: withTest(state.fields, markerCode, state.value?.unitOriginal ?? ''), fieldIssue: null }); },
    /** "Next": the checks of the fields; nothing is sent. */
    next(): boolean {
      if (!state.value) return false;
      const c = checkCorrection(contentOf(state.value), state.fields);
      if (!c.ok) { move({ fieldIssue: c.issue }); return false; }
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
      const c = checkCorrection(contentOf(v), state.fields);
      if (!c.ok) { move({ step: 'edit', fieldIssue: c.issue }); return; }
      const issue = reasonIssue(state.reasonCode, state.reasonText);
      if (issue || !state.reasonCode) { move({ reasonIssue: issue }); return; }
      const req: CorrectionRequest = { p_value_id: v.id, p_expected_version: v.version, ...c.body, p_reason_code: state.reasonCode, p_reason: state.reasonCode === 'other' ? reasonTextOf(state.reasonText) : null };
      const mine = ++ticket;
      set({ saving: true, problem: null, reasonIssue: null });
      const token = await tokenOrNull();
      if (mine !== ticket) return;
      if (!token) { move({ saving: false, problem: 'failed' }); return; } // nothing was sent
      const a = await deps.api.correct(token, req);
      if (mine !== ticket) return;
      if (a.ok) {
        const r = await deps.api.read(token, v.id);
        if (mine !== ticket) return;
        // saved, whatever the read says: what was sent is shown when it cannot be read again
        done(r.ok ? r.value : { ...v, version: a.version, status: 'confirmed', markerCode: req.p_marker_code, valueOriginal: req.p_value_original, unitOriginal: req.p_unit_original, valueNormalised: req.p_value_normalised, unitNormalised: req.p_unit_normalised, flag: sameResult(v.valueOriginal ?? '', req.p_value_original) ? v.flag : null });
        return;
      }
      switch (a.kind) {
        case 'no_answer': return readBack(mine, token, req, false);
        case 'changed_meanwhile': return readBack(mine, token, req, true);
        case 'rate_limited': move({ saving: false, problem: 'limit' }); return;
        case 'not_allowed': move({ step: 'value', saving: false, problem: 'refused' }); return;
        case 'invalid_value': move({ step: 'edit', saving: false, fieldIssue: wordForm(contentOf(v), state.fields.value) ? 'word' : 'number' }); return;
        default: move({ saving: false, problem: 'failed' });
      }
    },
    /** Closing, sign-out, another person: everything read and typed is forgotten. */
    dispose(): void { ticket++; unanswered = []; state = initial(state.saved, state.focusSeq); for (const l of [...listeners]) l(); },
  };
}
export type CorrectionStore = ReturnType<typeof createCorrection>;
