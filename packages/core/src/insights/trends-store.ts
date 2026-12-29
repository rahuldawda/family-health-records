// S5-B7 (security plan 2.2): the one person a Trends screen shows, and the values read for them. A small store with subscribe/state, the same shape as the person choice
// controller, so both apps read it with useSyncExternalStore. Changing the person clears the old person's rows BEFORE the new request starts, so two people's values are
// never in memory together for one render; an answer for a person who is no longer the one asked for is dropped. Rows of another profile are left out and counted.
// Nothing is stored or logged here; `onCode` receives registered codes only (never a marker, value, date or id).
import { readAgain, type Wait } from '../corrections/marks.ts';
import type { ChartReadResult } from './chart-api.ts';
import { buildSeries, type ChartRow, type Series } from './series.ts';

export const TRENDS_FOREIGN_ROW_CODE = 'trends_foreign_row';
export const TRENDS_LOAD_FAILED_CODE = 'trends_load_failed';

export type TrendsState =
  | { status: 'idle' }
  | { status: 'loading'; personId: string }
  | { status: 'ready'; personId: string; rows: ChartRow[]; series: Series[]; dropped: number; /** A value was changed and the new rows could not be read: read them before these are shown as results. */ outdated?: true }
  | { status: 'error'; personId: string; code: 'invalid_markers' | 'forbidden' | 'offline' | 'failed' };

export interface TrendsDeps {
  /** One read of every marker of one person: `rpc/chart_values` by POST. */
  read: (profileId: string) => Promise<ChartReadResult>;
  onCode?: (code: string) => void;
  wait?: Wait;
}

export function createTrends(deps: TrendsDeps) {
  let state: TrendsState = { status: 'idle' };
  let ticket = 0;
  const listeners = new Set<() => void>();
  const set = (s: TrendsState): void => { state = s; for (const l of [...listeners]) l(); };
  const code = (c: string): void => { try { deps.onCode?.(c); } catch { /* a failing sink never breaks the screen */ } };

  async function load(personId: string): Promise<void> {
    const mine = ++ticket;
    // the old person's rows are gone before the request starts
    set({ status: 'loading', personId });
    let r: ChartReadResult;
    try { r = await deps.read(personId); } catch { r = { ok: false, status: 0, code: 'failed', messageKey: 'chart.loadFailed' }; }
    if (mine !== ticket) return;
    if (!r.ok) { code(TRENDS_LOAD_FAILED_CODE); set({ status: 'error', personId, code: r.code }); return; }
    const own = r.rows.filter((x) => x.profile_id === personId);
    const dropped = r.rows.length - own.length;
    if (dropped > 0) code(TRENDS_FOREIGN_ROW_CODE);
    set({ status: 'ready', personId, rows: own, series: buildSeries(own), dropped });
  }
  return {
    state: (): TrendsState => state,
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
    load,
    /** STORY-114: read the same person again after a change. What is drawn stays until the new rows are there; when they cannot be read, the rows are marked as outdated. */
    async refresh(): Promise<void> {
      if (state.status !== 'ready') return;
      const personId = state.personId;
      const mine = ++ticket;
      let r: ChartReadResult;
      try { r = await readAgain(() => deps.read(personId), (x) => x.ok, { live: () => mine === ticket, ...(deps.wait ? { wait: deps.wait } : {}) }); } catch { r = { ok: false, status: 0, code: 'failed', messageKey: 'chart.loadFailed' }; }
      if (mine !== ticket) return;
      if (!r.ok) { code(TRENDS_LOAD_FAILED_CODE); set({ ...state, outdated: true }); return; }
      const own = r.rows.filter((x) => x.profile_id === personId);
      set({ status: 'ready', personId, rows: own, series: buildSeries(own), dropped: r.rows.length - own.length });
    },
    /** Same person again (Try again). */
    retry(): Promise<void> { return state.status === 'idle' ? Promise.resolve() : load(state.personId); },
    /** Forgets everything (sign out, or the person choice is not known). */
    clear(): void { ticket++; set({ status: 'idle' }); },
  };
}
export type TrendsStore = ReturnType<typeof createTrends>;
