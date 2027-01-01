import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { accountIdFromToken, createSummaryController, waitingActors, type FamilyApi, type PersonChoiceController, type SummaryController, type SummaryRead, type SummarySource, type SummaryView } from '@fhr/core';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { openValuesToCheck } from '../review/access.ts';

export type SummaryPage = (source: SummarySource, o: { close: () => void; opener: unknown; look: 'standard' | 'calm'; online: boolean }) => ReactNode;

/** What the Home summary slot needs (STORY-028). It is mounted by the app around Home; with no provider the slot draws nothing (the S5-0b seam). */
export interface SummaryContextValue {
  /** Null until the Home person is known: nothing about a person is drawn before that. */
  personId: string | null;
  view: SummaryView;
  retry: () => void;
  /** The Home slot calls this each time it comes on screen: reads again behind what is drawn. */
  refresh: () => void;
  /** Whether the device says it is online (Calm's "Try again"). */
  online: boolean;
  /** Who may check waiting values and whom to wait for; empty until it is known. `onCheck` opens Values to check (S5-A11) for the Home person; "Check them" is drawn only with `canConfirm`. */
  waiting: { by: string | null; canConfirm: boolean; onCheck?: () => void };
  /** Opens a card's trend (S5-B7, TR-2). Absent until that screen exists: the card is then plain text. */
  onOpenTrend?: (personId: string, code: string) => void;
  /** Opens the Reports tab. */
  onOpenReports?: () => void;
  /** DF-4 over Home for "See on report" (AC-8). The app supplies it; without it no card offers the button. */
  page?: SummaryPage;
}
const Ctx = createContext<SummaryContextValue | null>(null);
export const useSummary = (): SummaryContextValue | null => useContext(Ctx);

/** Reads the summary of the Home person (S5-B4's choice) and keeps it in step: a new person starts a new load at once, and the connection returning retries once. */
export function SummaryProvider({ choice, read, family, getToken, online, onOpenTrend, onOpenReports, page, children }: { choice: PersonChoiceController; read: SummaryRead; family: FamilyApi; getToken: () => Promise<string | null>; online: boolean; onOpenTrend?: SummaryContextValue['onOpenTrend']; onOpenReports?: () => void; page?: SummaryPage; children: ReactNode }) {
  const pc = useOptionalPersonChoice(choice);
  const controller: SummaryController = useMemo(() => createSummaryController(read), [read]);
  const st = useSyncExternalStore(controller.subscribe, controller.state, controller.state);
  const personId = pc?.status === 'ready' ? choice.resolve('home').personId : null;
  useEffect(() => { controller.show(personId); }, [controller, personId]);
  // the connection returns: one retry of a summary that was not loaded
  const kind = st.view.kind;
  // who may check the waiting values: read once when the waiting panel is due; unknown means no "Check them" and no "Waiting for ..." line. A read that failed is made again as the summary's own is: back on Home,
  // "Try again", or the connection returning.
  const [actors, setActors] = useState<{ personId: string; canConfirm: boolean; by: string | null } | null>(null);
  const needActors = personId !== null && kind === 'waiting' && st.personId === personId;
  const [missedRef] = useState(() => ({ current: false }));
  const [attempt, setAttempt] = useState(0);
  const again = useMemo(() => {
    const actorsAgain = () => { if (missedRef.current) { missedRef.current = false; setAttempt((n) => n + 1); } };
    return { actors: actorsAgain, retry: () => { actorsAgain(); controller.retry(); }, refresh: () => { actorsAgain(); controller.refresh(); } };
  }, [controller, missedRef]);
  // the connection returns: one retry of a summary that was not loaded
  useEffect(() => {
    if (!online) return;
    if (kind === 'offline') controller.retry();
    again.actors();
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!needActors || personId === null) return;
    let live = true;
    missedRef.current = false;
    void (async () => {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      const rows = token && me ? await family.loadFamilyRows(token) : null;
      if (!live) return;
      if (rows && rows.ok && me) setActors({ personId, ...waitingActors(rows, me, personId) });
      else missedRef.current = true;
    })().catch(() => { if (live) missedRef.current = true; /* unknown: nothing extra is drawn */ });
    return () => { live = false; };
  }, [needActors, personId, family, getToken, attempt, missedRef]);
  const value = useMemo<SummaryContextValue>(() => ({
    personId,
    // until the controller has answered for this person the view is loading: a card of another person is never left on screen
    view: personId !== null && st.personId === personId ? st.view : { kind: 'loading' },
    retry: again.retry,
    refresh: again.refresh,
    online,
    waiting: actors && actors.personId === personId ? { by: actors.by, canConfirm: actors.canConfirm, onCheck: () => openValuesToCheck(actors.personId) } : { by: null, canConfirm: false },
    onOpenTrend,
    onOpenReports,
    page,
  }), [personId, st, again, actors, online, onOpenTrend, onOpenReports, page]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
