// S5-B9 (STORY-025): the state of the Reports list, one controller over an injected port, shared by the web and Android apps so the screens stay thin. It holds no health text
// beyond the rows it is given, keeps nothing on the device, and logs nothing. A new person choice starts a new load and the old rows are gone at once (never two people on one list).
import { groupTimeline, countLine, cursorOf, yearOf, yearOptions, PAGE_SIZE, type CountLine, type TimelineCursor, type YearGroup } from './timeline.ts';
import { NO_VALUES, valueCounts, type ValueCounts, type ValueRow } from './report-values.ts';
import type { ReportDoc } from './report-doc.ts';

export interface ReportRowView extends ReportDoc { counts: ValueCounts }
/** `refused`: the server answered and said no (a 4xx such as 401 or 403), so what is already drawn may no longer be shown. No connection and server faults are not refusals. */
export type PortResult<T> = ({ ok: true } & T) | { ok: false; offline: boolean; refused?: true };
export interface ReportsScope { /** Profile ids to read; null reads every profile the reader may see. */ profileIds: string[] | null; /** A key that changes when the person choice changes. */ key: string }

export interface ReportsPort {
  page(i: { profileIds: string[] | null; after?: TimelineCursor; limit: number; columns?: string }): Promise<PortResult<{ docs: ReportDoc[]; hasMore: boolean }>>;
  years(i: { profileIds: string[] | null }): Promise<PortResult<{ years: string[] }>>;
  values(documentIds: string[]): Promise<PortResult<{ rows: ValueRow[] }>>;
  /** Whether the reader still belongs to a family. With it, a list kept for Back is checked again. */
  member?(): Promise<PortResult<{ member: boolean }>>;
}

export interface ReportsListState {
  /** The scope (`ReportsScope.key`) these rows were read for. A screen draws rows only when it is the scope it wants now. */
  scopeKey?: string;
  /** `loading` until the first page has loaded; then exactly one of ready (a list), empty, error, offline. */
  status: 'loading' | 'ready' | 'empty' | 'error' | 'offline';
  rows: ReportRowView[];
  groups: YearGroup<ReportRowView>[];
  count: CountLine | null;
  /** Every group the person has (also the ones not loaded yet), newest first, 'undated' last. */
  years: string[];
  hasMore: boolean;
  /** The state of "Show older reports" and of "Go to year" loading more. */
  older: 'idle' | 'loading' | 'error' | 'offline';
  /** Where focus goes after a load that the person asked for; `seq` changes each time so a screen can act once. */
  focus: { seq: number; target: { kind: 'row'; id: string } | { kind: 'year'; year: string } | null };
}

/**
 * The state a screen may draw for the person it wants now. Rows read for another scope are "loading": the person can change without a tap (the people are read again), and the new list starts
 * only after the screen has drawn once.
 */
export function stateFor(state: ReportsListState, scopeKey: string | null): ReportsListState {
  return scopeKey !== null && state.scopeKey !== undefined && state.scopeKey !== scopeKey ? { ...state, status: 'loading' } : state;
}

const EMPTY: ReportsListState = { status: 'loading', rows: [], groups: [], count: null, years: [], hasMore: false, older: 'idle', focus: { seq: 0, target: null } };

export function createReportsList(port: ReportsPort, pageSize: number = PAGE_SIZE, columns?: string) {
  let state: ReportsListState = EMPTY;
  let scope: ReportsScope | null = null;
  let total = 0;
  let seq = 0;
  // "Go to year": the year asked for last wins; one run loads towards it. `paging` is the older page being read, if any.
  let wanted = '';
  let jump: { seq: number; done: Promise<void> } | null = null;
  let paging: Promise<unknown> | null = null;
  const listeners = new Set<() => void>();
  const set = (next: Partial<ReportsListState>) => { state = { ...state, ...next }; for (const l of [...listeners]) l(); };
  const safe = async <T,>(fn: () => Promise<PortResult<T>>): Promise<PortResult<T>> => { try { return await fn(); } catch { return { ok: false, offline: false }; } };

  const arrange = (rows: ReportRowView[]): Partial<ReportsListState> => {
    const groups = groupTimeline(rows);
    return { rows, groups, count: countLine({ loadedYears: groups.map((g) => g.year), olderCount: Math.max(0, total - rows.length), total }) };
  };

  /** One page after the last loaded report, with the counts of its values. */
  async function readPage(mine: number, after: TimelineCursor | undefined): Promise<PortResult<{ rows: ReportRowView[]; hasMore: boolean }>> {
    const s = scope!;
    const p = await safe(() => port.page({ profileIds: s.profileIds, after, limit: pageSize, columns }));
    if (!p.ok) return p;
    const v = p.docs.length > 0 ? await safe(() => port.values(p.docs.map((d) => d.id))) : ({ ok: true, rows: [] as ValueRow[] } as const);
    if (!v.ok) return v;
    if (mine !== seq) return { ok: false, offline: false };
    const counts = valueCounts(v.rows);
    return { ok: true, rows: p.docs.map((d) => ({ ...d, counts: counts.get(d.id) ?? NO_VALUES })), hasMore: p.hasMore };
  }

  /** Pages from the top until at least `count` reports are read, or there are no more. */
  async function readAgain(mine: number, count: number): Promise<PortResult<{ rows: ReportRowView[]; hasMore: boolean }>> {
    const rows: ReportRowView[] = [];
    for (let after: TimelineCursor | undefined; ; after = cursorOf(rows.at(-1)!)) {
      const r = await readPage(mine, after);
      if (!r.ok) return r;
      rows.push(...r.rows);
      if (!r.hasMore || rows.length >= count || r.rows.length === 0) return { ok: true, rows, hasMore: r.hasMore };
    }
  }

  /** Starts over for a person (or Everyone): the old rows are gone at once, `loading` shows, then the first page. */
  async function load(next: ReportsScope, force = false): Promise<void> {
    // The same person, already loaded (or loading): keep the list as it is, so coming Back from a report finds every page the person had loaded.
    if (!force && scope && scope.key === next.key && (state.status === 'ready' || state.status === 'empty' || state.status === 'loading')) {
      void recheck();
      return;
    }
    const mine = ++seq;
    scope = next;
    total = 0;
    set({ ...EMPTY, focus: state.focus, scopeKey: next.key });
    const [page, years] = await Promise.all([readPage(mine, undefined), safe(() => port.years({ profileIds: next.profileIds }))]);
    if (mine !== seq) return;
    if (!page.ok || !years.ok) { set({ status: (!page.ok ? page.offline : false) || (!years.ok && years.offline) ? 'offline' : 'error' }); return; }
    total = Math.max(years.years.length, page.rows.length);
    if (page.rows.length === 0) { set({ status: 'empty', years: [], hasMore: false }); return; }
    set({ status: 'ready', years: yearOptions(years.years), hasMore: page.hasMore || total > page.rows.length, older: 'idle', ...arrange(page.rows) });
  }

  /** `rows` as the list now, after some were dropped. */
  function keep(rows: ReportRowView[], years?: string[]): void {
    if (rows.length === 0 && total === 0) { set({ ...EMPTY, focus: state.focus, status: 'empty' }); return; }
    set({ status: 'ready', hasMore: rows.length < total, ...(years ? { years: yearOptions(years) } : {}), ...arrange(rows) });
  }

  /**
   * The kept list against the server, quietly (nothing shows while it runs): as many reports as are kept are read again, and a kept row that this read does not hold is dropped
   * (one pushed past it by newer reports comes back with "Show older reports"). A refusal, or no membership, removes every row and shows the error; no connection or a server fault
   * leaves what is drawn.
   */
  async function recheck(): Promise<void> {
    const s = scope;
    if (!s || !port.member || (state.status !== 'ready' && state.status !== 'empty')) return;
    const mine = seq;
    const kept = new Set(state.rows.map((r) => r.id));
    const [who, page, years] = await Promise.all([safe(() => port.member!()), readAgain(mine, kept.size), safe(() => port.years({ profileIds: s.profileIds }))]);
    if (mine !== seq) return;
    if ((!who.ok && who.refused) || (who.ok && !who.member) || (!page.ok && page.refused) || (!years.ok && years.refused)) {
      seq++;
      total = 0;
      set({ ...EMPTY, focus: state.focus, status: 'error' });
      return;
    }
    if (!page.ok || !years.ok) return;
    const fresh = new Map(page.rows.map((r) => [r.id, r]));
    // a row added while this ran ("Show older reports") was read just now, so it stays
    let rows = state.rows.flatMap((r) => { const now = fresh.get(r.id); return now ? [now] : kept.has(r.id) ? [] : [r]; });
    if (rows.length === 0) rows = page.rows;
    total = Math.max(years.years.length, rows.length);
    keep(rows, years.years);
  }

  /** `older`, remembered while it runs. */
  async function nextPage(focusFirstNew: boolean): Promise<boolean> {
    const run = older(focusFirstNew);
    if (state.older === 'loading') paging ??= run.finally(() => { paging = null; });
    return run;
  }

  async function jumpToWanted(): Promise<void> {
    const mine = seq;
    if (paging) await paging; // "Show older reports" was still loading: its rows are on screen before this jump counts them
    if (mine !== seq) return;
    const reached = () => state.groups.some((g) => g.year === wanted);
    const before = state.rows.length;
    while (!reached() && state.hasMore) {
      if (!(await nextPage(false))) return;
    }
    if (mine !== seq || !reached()) return;
    // Reports fetched by this jump stop at the end of that year's group (not the whole last page), so the count line says what is above the older reports.
    // Reports that were already on screen are never taken away.
    const year = wanted;
    const lastOfYear = state.rows.reduce((n, r, i) => (yearOf(r.documentDate) === year ? i : n), -1);
    const rows = state.rows.slice(0, Math.max(before, lastOfYear + 1));
    set({ ...arrange(rows), hasMore: rows.length < total, focus: { seq: state.focus.seq + 1, target: { kind: 'year', year } } });
  }

  /** The next page (the button "Show older reports"); focus moves to the first new row. Returns whether a page was added. */
  async function older(focusFirstNew: boolean): Promise<boolean> {
    if (state.status !== 'ready' || !state.hasMore || state.older === 'loading') return false;
    const mine = seq;
    const last = state.rows.at(-1);
    set({ older: 'loading' });
    const r = await readPage(mine, last ? cursorOf(last) : undefined);
    if (mine !== seq) return false;
    if (!r.ok) { set({ older: r.offline ? 'offline' : 'error' }); return false; }
    const rows = [...state.rows, ...r.rows];
    const first = r.rows[0];
    set({ ...arrange(rows), hasMore: r.hasMore && rows.length < total, older: 'idle', ...(focusFirstNew && first ? { focus: { seq: state.focus.seq + 1, target: { kind: 'row' as const, id: first.id } } } : {}) });
    return true;
  }

  return {
    state: (): ReportsListState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load,
    /** Try again after a failure: the first page again, or the older page that failed. */
    async retry(): Promise<void> {
      if (state.status === 'error' || state.status === 'offline') { if (scope) await load(scope, true); return; }
      if (state.older === 'error' || state.older === 'offline') await nextPage(true);
    },
    showOlder: () => nextPage(true),
    /** "Go to year": loads pages up to and including that year's group (the list stays continuous from the newest year), then focus goes to the year heading. Chosen again while loading: the last choice wins. */
    goToYear(year: string): Promise<void> {
      if (state.status !== 'ready' || !state.years.includes(year)) return Promise.resolve();
      wanted = year;
      if (jump?.seq === seq) return jump.done;
      const mine = { seq, done: Promise.resolve() };
      jump = mine;
      mine.done = jumpToWanted().finally(() => { if (jump === mine) jump = null; });
      return mine.done;
    },
    /** A report its own screen found to be gone. */
    drop(documentId: string): void {
      const rows = state.rows.filter((r) => r.id !== documentId);
      if (state.status !== 'ready' || rows.length === state.rows.length) return;
      total = Math.max(rows.length, total - 1);
      keep(rows);
    },
    /** The person left the screen: nothing is kept. */
    reset(): void { seq++; scope = null; total = 0; state = { ...EMPTY, focus: state.focus }; for (const l of [...listeners]) l(); },
  };
}
export type ReportsListController = ReturnType<typeof createReportsList>;
