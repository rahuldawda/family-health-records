// STORY-127, ADR-014: the store of the page that checks a whole report: what the person ticked or filled in, one save for all of it, and what came back. Shared by the web and Android screens, which stay thin.
// Everything lives in memory: nothing is stored or logged, and `onCode` gets registered codes only. Nothing is ticked here unless a person asked for it.
import { answerOf, answersOf, rowsOfReport, tally, type ReportRows, type RowForm, type RowResult } from './answer-many.ts';
import type { ReviewApi } from './api.ts';
import type { ReviewValue } from './types.ts';

export type CheckAllNote =
  /** Saved, and `left` rows still wait. */
  | { k: 'saved'; saved: number; left: number }
  /** Every row of the report has an answer. */
  | { k: 'done' }
  /** Some or all were not saved; they are still ticked. */
  | { k: 'partly'; saved: number; kept: number }
  | { k: 'failed' | 'limit' | 'refused' };
export interface CheckAllState {
  status: 'loading' | 'ready' | 'error' | 'offline';
  /** Every value of the report that is not rejected, as last read. */
  values: ReviewValue[];
  /** The waiting rows by group, in the order of the paper. They move only when a save took rows away or the report was read again. */
  rows: ReportRows;
  /** What the person typed for a row, or "not a test result". Kept when its tick is taken away. */
  forms: ReadonlyMap<string, RowForm>;
  ticked: ReadonlySet<string>;
  /** Rows somebody else answered: they say so, and do not count. */
  gone: ReadonlySet<string>;
  /** Waiting rows that are not ticked and not gone. */
  left: number;
  /** The number on its way to the server; 0: nothing is being saved. */
  saving: number;
  note: CheckAllNote | null;
  /** Counts up with every answer of a save: focus goes to the line that says what happened. */
  noteSeq: number;
}
export interface CheckAllDeps {
  api: Pick<ReviewApi, 'ofReport' | 'answerMany'>;
  token: () => Promise<string | null>;
  /** Told each answer the server has accepted (the kept count of Home's card). */
  onAccepted?: (profileId: string, answer: 'confirmed' | 'rejected') => void;
  onCode?: (code: 'review_load_failed' | 'review_save_failed') => void;
}

const NO_ROWS: ReportRows = { closely: [], newTests: [], clear: [] };
const initial = (): CheckAllState => ({ status: 'loading', values: [], rows: NO_ROWS, forms: new Map(), ticked: new Set(), gone: new Set(), left: 0, saving: 0, note: null, noteSeq: 0 });

export function createCheckAll(deps: CheckAllDeps) {
  let state = initial();
  let documentId = '';
  let ticket = 0;
  const listeners = new Set<() => void>();
  const pending = (): ReviewValue[] => state.values.filter((v) => v.status === 'pending');
  function set(p: Partial<CheckAllState>): void {
    state = { ...state, ...p };
    state = { ...state, left: pending().filter((v) => !state.ticked.has(v.id) && !state.gone.has(v.id)).length };
    for (const l of [...listeners]) l();
  }
  const find = (id: string): ReviewValue | undefined => pending().find((v) => v.id === id && !state.gone.has(id));
  /** What a tick of this row would save: what was typed there, or "the same as the paper". */
  const formOf = (id: string): RowForm => state.forms.get(id) ?? { kind: 'same' };
  const tickable = (id: string): boolean => { const v = find(id); return v !== undefined && answerOf(v, formOf(id)).ok; };

  async function read(keep: boolean): Promise<boolean> {
    const mine = ++ticket;
    const token = await deps.token().catch(() => null);
    const r = token ? await deps.api.ofReport(token, documentId) : null;
    if (mine !== ticket) return false;
    if (!r?.ok) {
      if (!keep) { deps.onCode?.('review_load_failed'); set({ status: r?.code === 'offline' ? 'offline' : 'error' }); }
      return false;
    }
    // a tick is for what was on the screen: a row that is not what it was loses its tick and what was typed for it
    const before = new Map(state.values.map((v) => [v.id, v] as const));
    const same = new Set(r.values.filter((v) => v.status === 'pending' && before.get(v.id)?.version === v.version).map((v) => v.id));
    set({ status: 'ready', values: r.values, rows: rowsOfReport(r.values), ...(keep ? { forms: new Map([...state.forms].filter(([id]) => same.has(id))), ticked: new Set([...state.ticked].filter((id) => same.has(id))), gone: new Set<string>() } : {}) });
    return true;
  }

  async function save(): Promise<boolean> {
    if (state.saving > 0 || state.status !== 'ready') return false;
    const answers = answersOf(state.values, new Map([...state.ticked].map((id) => [id, formOf(id)])));
    if (answers.length === 0) return false;
    const mine = ticket; const report = documentId; // the answers are of this report, also when another is opened while the token is fetched
    set({ saving: answers.length, note: null });
    const token = await deps.token().catch(() => null);
    const results: RowResult[] = token ? await deps.api.answerMany(token, report, answers) : answers.map((a) => ({ id: a.id, ok: false, kind: 'signed_out' }));
    const t = tally(results);
    const by = new Map(answers.map((a) => [a.id, a] as const));
    for (const id of t.saved) { const v = state.values.find((x) => x.id === id); if (v) deps.onAccepted?.(v.profileId, by.get(id)?.kind === 'notResult' ? 'rejected' : 'confirmed'); }
    if (mine !== ticket) return false; // left or signed out meanwhile: what was saved is saved
    const saved = new Set(t.saved);
    const gone = new Set([...state.gone, ...t.gone]);
    // the saved rows leave the list; the values stay, for "already on this report"
    const values = state.values.filter((v) => !(saved.has(v.id) && by.get(v.id)?.kind === 'notResult')).map((v): ReviewValue => {
      const a = saved.has(v.id) ? by.get(v.id) : undefined;
      if (!a) return v;
      const typed = a.kind === 'own' ? { markerCode: null, ownTestName: a.body.p_own_test_name, valueOriginal: a.body.p_value_original, unitOriginal: a.body.p_unit_original }
        : a.kind === 'change' ? { markerCode: a.body.p_marker_code, valueOriginal: a.body.p_value_original, unitOriginal: a.body.p_unit_original } : {};
      return { ...v, ...typed, status: 'confirmed' };
    });
    const ticked = new Set([...state.ticked].filter((id) => !saved.has(id) && !gone.has(id)));
    const waiting = values.filter((v) => v.status === 'pending' && !gone.has(v.id)).length;
    const note: CheckAllNote | null = t.kept.length === 0 ? (waiting === 0 ? { k: 'done' } : t.saved.length === 0 ? null : { k: 'saved', saved: t.saved.length, left: waiting })
      : t.why === 'rate_limited' ? { k: 'limit' } : t.why === 'not_allowed' ? { k: 'refused' } : t.saved.length === 0 ? { k: 'failed' } : { k: 'partly', saved: t.saved.length, kept: t.kept.length };
    if (t.kept.length > 0) deps.onCode?.('review_save_failed');
    set({ values, rows: rowsOfReport(values), forms: new Map([...state.forms].filter(([id]) => !saved.has(id) && !gone.has(id))), ticked, gone, saving: 0, note, noteSeq: state.noteSeq + 1 });
    return t.kept.length === 0;
  }

  const tick = (ids: readonly string[], on: boolean): void => {
    if (state.saving > 0) return;
    const ticked = new Set(state.ticked);
    for (const id of ids) if (!on) ticked.delete(id); else if (tickable(id)) ticked.add(id);
    set({ ticked, note: null });
  };
  return {
    state: (): CheckAllState => state,
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
    open(id: string): Promise<boolean> { documentId = id; state = initial(); set({}); return read(false); },
    retry(): Promise<boolean> { set({ status: 'loading' }); return read(false); },
    /** Reads the report again behind the screen (a value was added): the ticks stay. */
    refresh: (): Promise<boolean> => read(true),
    tick,
    /** "Done" on the form: the row comes back ticked. */
    fill(id: string, form: RowForm): void {
      const v = find(id);
      if (!v || state.saving > 0 || !answerOf(v, form).ok) return;
      const forms = new Map(state.forms);
      if (form.kind === 'same') forms.delete(id); else forms.set(id, form);
      set({ forms, ticked: new Set([...state.ticked, id]), note: null });
    },
    /** "Undo" of "not a test result": the row is as the app read it, without a tick. */
    unmark(id: string): void {
      if (state.saving > 0) return;
      const forms = new Map(state.forms); forms.delete(id);
      const ticked = new Set(state.ticked); ticked.delete(id);
      set({ forms, ticked });
    },
    save,
    /** Leaving, sign-out: everything read, ticked and typed is forgotten. */
    clear(): void { ticket++; state = initial(); for (const l of [...listeners]) l(); },
  };
}
export type CheckAllStore = ReturnType<typeof createCheckAll>;

/** The rows that stand under one group button. Rows under a heading the app does not know are in a group of that heading only, on one page of the report. */
export function inGroups<T extends { heading?: string; value?: ReviewValue }>(rows: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  const same = (a: T, b: T): boolean => a.heading === b.heading && (a.heading === undefined || a.value?.pageNo === b.value?.pageNo);
  for (const r of rows) { const last = out.at(-1); if (last && last.length < Math.max(1, size) && same(last[0]!, r)) last.push(r); else out.push([r]); }
  return out;
}
/** Where the words above a row stand when neighbours say the same ones: once above the run (`first`), and not again in it (`again`); `one`: this row alone says them. Null: the row has none. */
export type HintAt = 'one' | 'first' | 'again';
export function hintRuns(hints: readonly (string | null)[]): (HintAt | null)[] {
  return hints.map((h, i) => (h === null ? null : h === hints[i - 1] ? 'again' : h === hints[i + 1] ? 'first' : 'one'));
}
export type GroupButton =
  /** Not every row was on the screen yet. */
  | { k: 'look'; n: number }
  /** `others`: some of the group are ticked already, or cannot be ticked together with the rest. */
  | { k: 'tick'; ids: string[]; others: boolean }
  /** Every row that can be is ticked; `undo` are those a press takes back (a row that was filled in keeps its tick). */
  | { k: 'ticked'; n: number; undo: string[] };
/**
 * The button of a group of clearly read rows (design section 4). A row whose picture did not load, or is drawn with letters too small to read (`failed`), is never in it, and it waits until every picture is there and every row was fully on the screen or had the focus.
 * A group of one has none.
 */
export function groupButton(ids: readonly string[], s: { ticked: ReadonlySet<string>; forms: ReadonlyMap<string, RowForm>; gone: ReadonlySet<string>; picture: (id: string) => 'loading' | 'ready' | 'failed'; seen: (id: string) => boolean }): GroupButton | null {
  const live = ids.filter((id) => !s.gone.has(id));
  if (live.length < 2) return null;
  const can = live.filter((id) => s.picture(id) !== 'failed');
  const open = can.filter((id) => !s.ticked.has(id));
  const ticked = live.filter((id) => s.ticked.has(id));
  if (open.length === 0) return ticked.length < 2 ? null : { k: 'ticked', n: ticked.length, undo: ticked.filter((id) => !s.forms.has(id)) };
  if (can.some((id) => s.picture(id) === 'loading' || !s.seen(id))) return { k: 'look', n: live.length };
  return { k: 'tick', ids: open, others: open.length < live.length };
}
