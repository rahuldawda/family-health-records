// S5-B8 (STORY-028): what the Home summary shows for the chosen person. One small controller shared by the web and the Android app; the screens only draw its view.
// `show(personId)` starts a load for that person at once (the view is `loading` and no card of the previous person remains); an answer for a person who is no longer
// shown is dropped. `refresh()` reads again behind what is drawn (the person is back on Home): no loading in between, and a failed read keeps the drawn values. Rows live in memory only (ADR-006). Nothing is logged here.
import { buildSummary, summaryConfig, type Summary, type SummaryOptions } from './summary.ts';
import type { ChartRow } from './series.ts';
import type { SummaryRead } from './summary-api.ts';

export type { SummaryRead, SummaryReadResult } from './summary-api.ts';

export type SummaryView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'offline' }
  /** No reports at all (NAVIGATION 11.4 state 1). */
  | { kind: 'empty' }
  /** Reports, but nothing read from them (state 2). */
  | { kind: 'empty_read' }
  /** Checked values, none that Home can draw, none waiting. `flagged`: how many of them are High or Low. */
  | { kind: 'not_shown'; flagged: number }
  /** Values wait and Home can draw none (state 3). `flagged`: checked High or Low values it cannot draw, when there are any. This panel carries the one "Check them". */
  | { kind: 'waiting'; count: number; flagged?: number }
  /** At least one checked value (state 4 when `summary.waiting` is above 0). */
  | { kind: 'content'; summary: Summary; /** The rows the summary was made of, for the chart beside the list (STORY-133). In memory only. */ rows?: readonly ChartRow[] };
export interface SummaryState { personId: string | null; view: SummaryView }

export interface SummaryController {
  state(): SummaryState;
  subscribe(l: () => void): () => void;
  /** The person shown (null: none yet). The same person again does nothing. */
  show(personId: string | null): void;
  /** Reads again for the person shown (the Retry button, or the connection returning). */
  retry(): void;
  /** Reads again for the person shown without leaving the current view (return to Home). Nothing to do before a person, or while a read that shows loading is in flight. */
  refresh(): void;
}

export function createSummaryController(read: SummaryRead, options: Pick<SummaryOptions, 'keyMarkers' | 'caps'> = summaryConfig): SummaryController {
  let current: SummaryState = { personId: null, view: { kind: 'loading' } };
  let seq = 0;
  const listeners = new Set<() => void>();
  const set = (s: SummaryState): void => { current = s; for (const l of [...listeners]) l(); };
  async function load(personId: string, behind = false): Promise<void> {
    const mine = ++seq;
    const before = current.view;
    if (!behind) set({ personId, view: { kind: 'loading' } });
    let code: 'offline' | 'failed' | 'forbidden' | null = null;
    let view: SummaryView;
    try {
      const r = await read(personId);
      if (!r.ok) { code = r.code; view = { kind: r.code === 'offline' ? 'offline' : 'error' }; }
      else {
        const summary = buildSummary(r.rows, { ...options, pendingElsewhere: r.pending });
        view = summary.hasKeyValues ? { kind: 'content', summary, rows: r.rows }
          : summary.waiting > 0 ? { kind: 'waiting', count: summary.waiting, ...(summary.notShownFlagged > 0 ? { flagged: summary.notShownFlagged } : {}) }
            : summary.checked > 0 ? { kind: 'not_shown', flagged: summary.notShownFlagged }
              : r.reports > 0 ? { kind: 'empty_read' } : { kind: 'empty' };
      }
    } catch {
      code = 'failed';
      view = { kind: 'error' };
    }
    if (mine !== seq) return;
    // behind a drawn summary, a read that could not be made changes nothing; "forbidden" still removes the values
    if (behind && (code === 'offline' || code === 'failed') && before.kind !== 'error' && before.kind !== 'offline') return;
    set({ personId, view });
  }
  return {
    state: () => current,
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    show(personId) {
      if (personId === current.personId) return;
      if (personId === null) { seq++; set({ personId: null, view: { kind: 'loading' } }); return; }
      void load(personId);
    },
    retry() { if (current.personId !== null) void load(current.personId); },
    refresh() { if (current.personId !== null && current.view.kind !== 'loading') void load(current.personId, true); },
  };
}
