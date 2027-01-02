// S5-A11: the review's one store (the same subscribe/state shape as the Trends store), shared by the web and Android screens, which stay thin. It holds the person's waiting values in memory,
// the place in the queue (the queue itself is the place: a checked value leaves it), this visit's skips, the held answer and what the screens say after each answer.
// Nothing here is stored or logged: `onCode` gets registered codes only, never a marker, value, name, id or date.
import { accountIdFromToken } from '../account-id.ts';
import config from './review-config.json' with { type: 'json' };
import { ungrouped } from '../extraction/parse.ts';
import { splitSign, type ValueSign } from './sign.ts';
import { afterRecheck, answerPatch, hasSign, outcomeOf, validateChange, type AnswerBody, type ServerAnswer } from './answer.ts';
import type { CheckedCounts } from './done.ts';
import { createAnswerHold, type FlushReason } from './held-answer.ts';
import { buildQueue, isUnreadable, needsForm, progressOf, skip as skipId, withSkipped, type Progress, type Queue } from './queue.ts';
import type { ReviewApi } from './api.ts';
import { answerOf, type RowForm } from './answer-many.ts';
import { validateOwnTest, type OwnTestFields } from './own-test.ts';
import type { ReviewDoc, ReviewValue } from './types.ts';

export const REVIEW_LOAD_FAILED_CODE = 'review_load_failed';
export const REVIEW_SAVE_FAILED_CODE = 'review_save_failed';

export type ReviewView = 'list' | 'check' | 'unreadable' | 'rest';
export type SnackKind = 'matches' | 'removed' | 'changed';
export interface ReviewState {
  status: 'idle' | 'loading' | 'ready' | 'error' | 'offline';
  personId: string | null;
  queue: Queue;
  /** This person's loaded values of live reports that are confirmed or rejected (`queue.counts.checked` covers only reports with values still waiting). */
  checked: CheckedCounts;
  /** This visit's order: the skipped values last. */
  visit: ReviewValue[];
  skipped: string[];
  view: ReviewView;
  currentId: string | null;
  progress: Progress | null;
  /** VR-5: the report just finished and the next one. */
  rest: { doneId: string; doneDate: string | null; nextId: string; checked: number; total: number } | null;
  snackbar: { kind: SnackKind; valueId: string; undo: boolean; seq: number } | null;
  saving: boolean;
  /** What the open value shows after an answer that was not saved or not wanted. */
  problem: null | 'saveError' | 'gone' | 'refused' | 'limit' | 'field';
  /** A held answer that failed after the person had moved on. */
  lastFailed: boolean;
  /** Counts up whenever focus should move to the progress line (after an answer, Undo or a new value). */
  focusSeq: number;
  /** Where focus goes when a value appears: the title on arrival, the progress line after an answer or Undo. */
  focus: 'title' | 'progress';
  /** This visit's number of answers (VR-1 says "Carry on checking" once something has been checked). */
  answered: number;
  /** The report date of each report read, by report id (for the report line). */
  docDates: Record<string, string | null>;
}

export interface ReviewDeps {
  api: ReviewApi;
  token: () => Promise<string | null>;
  /** How long the Undo snackbar shows. */
  durationMs: () => number;
  /** A write that must outlive a closing page (web: fetch keepalive). */
  keepaliveOnLeave?: boolean;
  /** Told each answer the server has accepted, with the person the value belongs to (OD-046: the kept count of Home's card). Never told of a failed or undone one. */
  onAccepted?: (profileId: string, answer: 'confirmed' | 'rejected') => void;
  startTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
  onCode?: (code: string) => void;
}

const EMPTY_QUEUE: Queue = { reports: [], items: [], counts: { waiting: 0, checked: 0, reports: 0, unreadable: 0 } };
const initial = (): ReviewState => ({ status: 'idle', personId: null, queue: EMPTY_QUEUE, checked: { confirmed: 0, rejected: 0 }, visit: [], skipped: [], view: 'list', currentId: null, progress: null, rest: null, snackbar: null, saving: false, problem: null, lastFailed: false, focusSeq: 0, focus: 'title', answered: 0, docDates: {} });

interface Held { accountId: string; profileId: string; valueId: string; body: AnswerBody; kind: 'matches' | 'removed' }

/** What a screen for `personId` may draw: what was read for another person is "loading", because the person can change without a press and the new read starts only after the screen has drawn once (STORY-122). */
export const reviewStateFor = (state: ReviewState, personId: string | null): ReviewState => (state.personId === null || state.personId === personId ? state : { ...initial(), status: 'loading', personId });

export function createReview(deps: ReviewDeps) {
  let state: ReviewState = initial();
  let values: ReviewValue[] = [];
  let docs: ReviewDoc[] = [];
  let me: string | null = null;
  /** Every value id read for the person in this visit, whatever its status now. */
  let seen = new Set<string>();
  let seenFor: string | null = null;
  let ticket = 0;
  let lastAttempt: (() => Promise<boolean>) | null = null;
  const listeners = new Set<() => void>();
  const startTimer = deps.startTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const code = (c: string): void => { try { deps.onCode?.(c); } catch { /* a failing sink never breaks the screen */ } };
  const emit = (): void => { for (const l of [...listeners]) l(); };
  const set = (patch: Partial<ReviewState>): void => { state = { ...state, ...patch }; emit(); };

  function derive(p: Partial<ReviewState> = {}): Partial<ReviewState> {
    if (!state.personId) return p;
    const queue = buildQueue(values, docs, { personId: state.personId });
    const skipped = (p.skipped ?? state.skipped).filter((id) => queue.items.some((v) => v.id === id));
    const visit = withSkipped(queue.items, skipped);
    const currentId = p.currentId !== undefined ? p.currentId : state.currentId;
    const live = new Set(docs.map((d) => d.id));
    const count = (status: ReviewValue['status']): number => values.filter((v) => v.status === status && (v.documentId === null || live.has(v.documentId))).length;
    return { ...p, queue, checked: { confirmed: count('confirmed'), rejected: count('rejected') }, skipped, visit, progress: currentId ? progressOf(queue, currentId) : null };
  }
  const apply = (p: Partial<ReviewState>): void => set(derive(p));
  const setStatus = (id: string, status: ReviewValue['status']): void => { values = values.map((v) => (v.id === id ? { ...v, status } : v)); };
  const find = (id: string | null): ReviewValue | undefined => (id ? values.find((v) => v.id === id) : undefined);
  const viewFor = (v: ReviewValue): ReviewView => (needsForm(v) ? 'unreadable' : 'check');

  // ---------- the held answer
  async function sendHeld(h: Held, reason: FlushReason): Promise<void> {
    const token = await Promise.resolve(deps.token()).catch(() => null);
    /** The message of this answer goes: its time is over, whatever became of the answer. */
    const over = (): void => { if (state.snackbar && state.snackbar.valueId === h.valueId && state.snackbar.undo) set({ snackbar: null }); };
    // an answer is never written after the session ended or under another account
    if (!token || accountIdFromToken(token) !== h.accountId) {
      // no token just now (no connection while it had to be renewed) and the person is still here: nothing was written, so the value waits again and they are told
      if (!token && me === h.accountId) { over(); code(REVIEW_SAVE_FAILED_CODE); restore(h.valueId); set({ lastFailed: true }); }
      return;
    }
    const r = await deps.api.answer(token, h.valueId, h.body, { keepalive: !!deps.keepaliveOnLeave && (reason === 'leave' || reason === 'background'), timeoutMs: config.saveTimeoutMs });
    over();
    if (r.ok) { deps.onAccepted?.(h.profileId, h.kind === 'matches' ? 'confirmed' : 'rejected'); return; }
    await heldFailed(h, r, token);
  }
  async function heldFailed(h: Held, r: Extract<ServerAnswer, { ok: false }>, token: string): Promise<void> {
    const open = state.view === 'check' || state.view === 'unreadable';
    const out = outcomeOf(r);
    if (out.screen === 'recheck') {
      const kind = r.kind === 'not_allowed' ? 'not_allowed' : 'invalid_transition';
      const again = await deps.api.stillWaiting(token, h.valueId);
      const waiting = again.ok && again.waiting;
      if (afterRecheck(waiting, kind) === 'refused') { restore(h.valueId); if (open) set({ problem: 'refused' }); return; }
      return; // someone else answered it, or its report went to Trash: nothing to say after the person moved on
    }
    code(REVIEW_SAVE_FAILED_CODE);
    restore(h.valueId);
    if (out.screen === 'limit' && open) set({ problem: 'limit' }); else set({ lastFailed: true });
  }
  /** The writes on their way, held answers and typed ones. */
  const writes = new Set<Promise<unknown>>();
  function writing<T>(w: Promise<T>): Promise<T> {
    writes.add(w);
    const done = (): void => { writes.delete(w); };
    void w.then(done, done);
    return w;
  }
  const hold = createAnswerHold<Held>({
    send: (h, reason) => writing(sendHeld(h, reason)), durationMs: () => deps.durationMs(), startTimer, clearTimer,
  });
  function restore(id: string): void {
    setStatus(id, 'pending');
    apply({});
  }

  // ---------- reading
  let keepSkips = false;
  /** `keepSkipped`: the same visit goes on and only the values are read again (back from the page of a report), so what the person put off stays put off. */
  async function load(personId: string, o: { keepSkipped?: boolean } = {}): Promise<void> {
    const mine = ++ticket;
    const same = state.personId === personId;
    keepSkips = same && o.keepSkipped === true;
    const startOver = (): void => {
      me = null;
      values = []; docs = [];
      state = { ...initial(), status: 'loading', personId, lastFailed: same && state.lastFailed, answered: same ? state.answered : 0, skipped: keepSkips ? state.skipped : [] };
      emit();
    };
    // the save below can take as long as the network does: another person's values are not left on screen for it (STORY-122)
    if (!same) startOver();
    await hold.flush('leave'); // the server's counts below include what was just answered
    if (mine !== ticket) return;
    startOver();
    const token = await deps.token();
    if (mine !== ticket) return;
    if (!token) { set({ status: 'error' }); return; }
    me = accountIdFromToken(token);
    const r = await deps.api.load(token, personId);
    if (mine !== ticket) return;
    if (!r.ok) { code(REVIEW_LOAD_FAILED_CODE); set({ status: r.code === 'offline' ? 'offline' : 'error' }); return; }
    values = r.values; docs = r.docs;
    if (seenFor !== personId) { seen = new Set(); seenFor = personId; }
    for (const v of values) seen.add(v.id);
    apply({ status: 'ready', view: 'list', currentId: null, docDates: Object.fromEntries(r.docs.map((d) => [d.id, d.docDate])) });
  }
  const retry = (): Promise<void> => (state.personId ? load(state.personId, { keepSkipped: keepSkips }) : Promise.resolve());

  // ---------- moving
  function openValue(v: ReviewValue | undefined | null, focus: 'title' | 'progress' = 'title'): void {
    if (!v) { apply({ view: 'list', currentId: null, rest: null, problem: null, snackbar: null }); return; }
    apply({ view: viewFor(v), currentId: v.id, rest: null, problem: null, saving: false, focusSeq: state.focusSeq + 1, focus });
  }
  /** The first value of the newest report (or of the report asked for), in this visit's order. */
  function start(documentId?: string): void {
    const first = documentId ? state.visit.find((v) => v.documentId === documentId) : state.visit[0];
    openValue(first ?? state.visit[0]);
  }
  const openSkipped = (): void => openValue(state.visit.find((v) => state.skipped.includes(v.id)));
  const openUnreadable = (): void => openValue(state.visit.find((v) => isUnreadable(v)));
  /** Opens one value by id (the web address), if it waits. */
  const openById = (id: string): boolean => { const v = state.visit.find((x) => x.id === id); if (v) openValue(v); return !!v; };

  /** Whether a value id is this person's: read for them now or earlier in this visit, waiting or not. */
  const knows = (id: string): boolean => seenFor === state.personId && seen.has(id);

  function advance(doneDoc: string | null): void {
    const fresh = state.visit.filter((v) => !state.skipped.includes(v.id));
    const sameReport = fresh.find((v) => v.documentId === doneDoc);
    if (sameReport) { openValue(sameReport, 'progress'); return; }
    const other = fresh[0];
    if (other && doneDoc) {
      const doneTotal = values.filter((v) => v.documentId === doneDoc && (v.status === 'confirmed' || v.status === 'rejected')).length;
      const q = state.queue;
      const rest = { doneId: doneDoc, doneDate: docs.find((d) => d.id === doneDoc)?.docDate ?? null, nextId: other.documentId as string, checked: q.reports.reduce((n, r) => n + r.checked, 0) + doneTotal, total: q.reports.reduce((n, r) => n + r.total, 0) + doneTotal };
      apply({ view: 'rest', currentId: null, rest, problem: null, saving: false, focusSeq: state.focusSeq + 1 });
      return;
    }
    apply({ view: 'list', currentId: null, rest: null, problem: null, saving: false });
  }
  const carryOn = (): void => { const next = state.rest?.nextId; start(next); };
  async function back(): Promise<void> {
    await hold.flush('leave');
    apply({ view: 'list', currentId: null, rest: null, problem: null, saving: false, snackbar: null });
  }

  // ---------- answers
  function answer(kind: 'matches' | 'notResult'): void {
    const v = find(state.currentId);
    if (!v || state.saving || !me) return;
    const body = answerPatch(kind);
    const h: Held = { accountId: me, profileId: v.profileId, valueId: v.id, body, kind: kind === 'matches' ? 'matches' : 'removed' };
    hold.hold(h);
    setStatus(v.id, kind === 'matches' ? 'confirmed' : 'rejected');
    const seq = (state.snackbar?.seq ?? 0) + 1;
    apply({ snackbar: { kind: h.kind, valueId: v.id, undo: true, seq }, answered: state.answered + 1, lastFailed: false, problem: null });
    advance(v.documentId);
  }
  function undo(): void {
    const s = state.snackbar;
    if (!s || !s.undo || !hold.undo()) return;
    setStatus(s.valueId, 'pending');
    const v = find(s.valueId);
    apply({ snackbar: null, answered: Math.max(0, state.answered - 1) });
    openValue(v, 'progress');
  }
  function skipCurrent(): void {
    const v = find(state.currentId);
    if (!v) return;
    const skipped = skipId(state.skipped, v.id);
    apply({ skipped });
    advance(v.documentId);
  }

  /** VR-3 and VR-4: written at once, never held. `fields.markerCode` is the test (VR-4: the one the person chose). */
  async function change(fields: { value: string; unit: string; markerCode?: string | null; sign?: ValueSign }): Promise<boolean> {
    const v = find(state.currentId);
    if (!v || state.saving) return false;
    const unreadable = needsForm(v);
    const markerCode = fields.markerCode ?? v.markerCode;
    // a result with a sign is never made a plain number by leaving the sign out
    if (hasSign(fields.value) || (fields.sign === undefined && splitSign(v.valueOriginal ?? '').sign)) { set({ problem: 'field' }); return false; }
    const check = validateChange({ markerCode, value: ungrouped(fields.value), unit: fields.unit });
    if (!check.ok || !markerCode) { set({ problem: 'field' }); return false; }
    const typed = { markerCode, value: fields.value, unit: check.unit, sign: fields.sign, printed: v.valueOriginal };
    const body = unreadable ? answerPatch('unreadable', typed) : answerPatch('change', typed);
    if (!body) { set({ problem: 'field' }); return false; }
    return write(v, (token) => deps.api.answer(token, v.id, body, { timeoutMs: config.saveTimeoutMs }), { markerCode, valueOriginal: body.value_original as string, unitOriginal: check.unit });
  }
  /** STORY-125: the open value is a test that is not in the list: saved as checked under the name on the paper. `validateOwnTest` says beforehand what is wrong, field by field. */
  async function changeOwn(fields: OwnTestFields): Promise<boolean> {
    const v = find(state.currentId);
    if (!v || state.saving) return false;
    const check = validateOwnTest(fields, v);
    if (!check.ok) { set({ problem: 'field' }); return false; }
    const b = check.body;
    return write(v, (token) => deps.api.saveOwnTest(token, v.id, b, { timeoutMs: config.saveTimeoutMs }),
      { markerCode: null, ownTestName: b.p_own_test_name, valueOriginal: b.p_value_original, unitOriginal: b.p_unit_original, refRangeText: b.p_ref_range_text, refLow: b.p_ref_low, refHigh: b.p_ref_high });
  }
  /** STORY-127: the form of the open value, with a listed test or the name on the paper: written at once, as one answer of the call that takes many. `answerOf` says beforehand what is wrong, field by field. */
  async function saveForm(form: RowForm): Promise<boolean> {
    const v = find(state.currentId);
    if (!v || state.saving) return false;
    const check = answerOf(v, form);
    if (!check.ok || !v.documentId) { set({ problem: 'field' }); return false; }
    const a = check.answer; const doc = v.documentId;
    return write(v, async (token): Promise<ServerAnswer> => {
      const r = (await deps.api.answerMany(token, doc, [a]))[0];
      if (!r) return { ok: false, kind: 'server' };
      if (r.ok) return { ok: true };
      return { ok: false, kind: r.kind === 'gone' ? 'invalid_transition' : r.kind === 'invalid' ? 'invalid_value' : r.kind === 'no_answer' ? 'network' : r.kind === 'not_allowed' || r.kind === 'rate_limited' ? r.kind : 'server' };
    }, 'body' in a ? { markerCode: 'p_marker_code' in a.body ? a.body.p_marker_code : null, ownTestName: 'p_own_test_name' in a.body ? a.body.p_own_test_name : null, valueOriginal: a.body.p_value_original, unitOriginal: a.body.p_unit_original } : {});
  }
  /** What a person typed, written at once. `saved` is what the value then holds. */
  function write(v: ReviewValue, send: (token: string) => Promise<ServerAnswer>, saved: Partial<ReviewValue>): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      set({ saving: true, problem: null });
      await hold.flush('next'); // an earlier held answer goes first, in order
      const token = await deps.token();
      if (!token) { set({ saving: false, problem: 'saveError' }); return false; }
      const r = await send(token);
      if (r.ok) {
        deps.onAccepted?.(v.profileId, 'confirmed');
        values = values.map((x) => (x.id === v.id ? { ...x, ...saved, status: 'confirmed' } : x));
        const seq = (state.snackbar?.seq ?? 0) + 1;
        apply({ snackbar: { kind: 'changed', valueId: v.id, undo: false, seq }, answered: state.answered + 1, saving: false, lastFailed: false });
        advance(v.documentId);
        const mine = seq;
        startTimer(() => { if (state.snackbar?.seq === mine && !state.snackbar.undo) set({ snackbar: null }); }, deps.durationMs());
        return true;
      }
      const out = outcomeOf(r);
      if (out.screen === 'recheck') {
        const kind = r.kind === 'not_allowed' ? 'not_allowed' : 'invalid_transition';
        const again = await deps.api.stillWaiting(token, v.id);
        const waiting = again.ok && again.waiting;
        if (afterRecheck(waiting, kind) === 'refused') { set({ saving: false, problem: 'refused' }); return false; }
        set({ saving: false, problem: 'gone' });
        const doc = v.documentId;
        startTimer(() => { values = values.filter((x) => x.id !== v.id); apply({}); advance(doc); if (state.view === 'check' || state.view === 'unreadable') set({ problem: 'gone' }); }, 0);
        return false;
      }
      code(REVIEW_SAVE_FAILED_CODE);
      set({ saving: false, problem: out.screen === 'field' ? 'field' : out.screen === 'limit' ? 'limit' : 'saveError' });
      return false;
    };
    lastAttempt = () => writing(run());
    return lastAttempt();
  }
  async function retrySave(): Promise<void> { const f = lastAttempt; if (f) await f(); }

  /** "Not a test result" on VR-4 is the same held answer; this is `answer('notResult')`. */
  const gone = (): void => {
    const v = find(state.currentId);
    if (!v) return;
    const doc = v.documentId;
    values = values.filter((x) => x.id !== v.id);
    apply({ problem: null });
    advance(doc);
  };

  // ---------- leaving
  const leave = (): Promise<void> => hold.flush('leave');
  const background = (): Promise<void> => hold.flush('background');
  async function signOut(): Promise<void> {
    await Promise.race([hold.flush('signout'), new Promise<void>((res) => { startTimer(res, 3000); })]);
    hold.drop();
  }
  /** The session ended (401, idle sign-out, another account): nothing held is sent. */
  function endSession(): void { hold.drop(); ticket++; values = []; docs = []; me = null; seen = new Set(); seenFor = null; state = initial(); emit(); }
  const clear = (): void => { void hold.flush('leave'); ticket++; values = []; docs = []; seen = new Set(); seenFor = null; state = initial(); emit(); };

  return {
    state: (): ReviewState => state,
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
    load, retry, start, openSkipped, openUnreadable, openById, knows, carryOn, back, answer, undo, skip: skipCurrent, change, changeOwn, saveForm, retrySave, gone,
    leave, background, signOut, endSession, clear, pauseSnackbar: () => hold.pause(), resumeSnackbar: () => hold.resume(),
    held: (): boolean => hold.pending() !== null,
    /** The answers still on their way, or null when there is none. */
    unsent: (): Promise<unknown> | null => (writes.size ? Promise.allSettled([...writes]) : null),
    dismissLastFailed: (): void => set({ lastFailed: false }),
    clearProblem: (): void => set({ problem: null }),
  };
}
export type ReviewStore = ReturnType<typeof createReview>;
