// S5-B8 (STORY-028): what the Home summary shows for the chosen person. One small controller shared by the web and the Android app; the screens only draw its view.
// `show(personId)` starts a load for that person at once (the view is `loading` and no card of the previous person remains); an answer for a person who is no longer
// shown is dropped. Rows live in memory only (ADR-006). Nothing is logged here.
import { buildSummary, summaryConfig, type Summary, type SummaryOptions } from './summary.ts';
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
  /** Values wait and none is checked (state 3). */
  | { kind: 'waiting'; count: number }
  /** At least one checked value (state 4 when `summary.waiting` is above 0). */
  | { kind: 'content'; summary: Summary };
export interface SummaryState { personId: string | null; view: SummaryView }

export interface SummaryController {
  state(): SummaryState;
  subscribe(l: () => void): () => void;
  /** The person shown (null: none yet). The same person again does nothing. */
  show(personId: string | null): void;
  /** Reads again for the person shown (the Retry button, or the connection returning). */
  retry(): void;
}

export function createSummaryController(read: SummaryRead, options: Pick<SummaryOptions, 'keyMarkers' | 'caps'> = summaryConfig): SummaryController {
  let current: SummaryState = { personId: null, view: { kind: 'loading' } };
  let seq = 0;
  const listeners = new Set<() => void>();
  const set = (s: SummaryState): void => { current = s; for (const l of [...listeners]) l(); };
  async function load(personId: string): Promise<void> {
    const mine = ++seq;
    set({ personId, view: { kind: 'loading' } });
    let view: SummaryView;
    try {
      const r = await read(personId);
      if (!r.ok) view = { kind: r.code === 'offline' ? 'offline' : 'error' };
      else {
        const summary = buildSummary(r.rows, { ...options, pendingElsewhere: r.pending });
        view = summary.hasKeyValues ? { kind: 'content', summary } : summary.waiting > 0 ? { kind: 'waiting', count: summary.waiting } : r.reports > 0 ? { kind: 'empty_read' } : { kind: 'empty' };
      }
    } catch {
      view = { kind: 'error' };
    }
    if (mine === seq) set({ personId, view });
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
  };
}
