import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { canEditCard, createSummaryController, type FamilyApi, type PersonChoiceController, type SummaryController, type SummaryRead, type SummaryView } from '@fhr/core';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { useFamilyRole } from '../useFamilyRole.ts';

/** What the Home summary slot needs (STORY-028). It is mounted by the app around Home; with no provider the slot draws nothing (the S5-0b seam). */
export interface SummaryContextValue {
  /** Null until the Home person is known: nothing about a person is drawn before that. */
  personId: string | null;
  personName: string;
  view: SummaryView;
  online: boolean;
  retry: () => void;
  /** True when this person may check waiting values (the PRD matrix); false or unknown: the "waiting for ..." line. Null while the role is unknown. */
  mayConfirm: boolean | null;
  /** Where a card opens its trend (S5-B7, TR-2). Absent until that screen exists: the card is then plain text, never a dead link. */
  trendHref?: (personId: string, code: string) => string;
}
const Ctx = createContext<SummaryContextValue | null>(null);
export const useSummary = (): SummaryContextValue | null => useContext(Ctx);

/** Reads the summary of the Home person (S5-B4's choice) and keeps it in step: a new person starts a new load at once, and the connection returning retries once. */
export function SummaryProvider({ choice, read, family, getToken, online, trendHref, children }: { choice: PersonChoiceController; read: SummaryRead; family: FamilyApi; getToken: () => Promise<string | null>; online: boolean; trendHref?: SummaryContextValue['trendHref']; children: ReactNode }) {
  const pc = useOptionalPersonChoice(choice);
  const controller: SummaryController = useMemo(() => createSummaryController(read), [read]);
  const st = useSyncExternalStore(controller.subscribe, controller.state, controller.state);
  const personId = pc?.status === 'ready' ? choice.resolve('home').personId : null;
  useEffect(() => { controller.show(personId); }, [controller, personId]);
  // the connection returns: one retry of a summary that was not loaded
  const kind = st.view.kind;
  useEffect(() => { if (online && (kind === 'offline')) controller.retry(); }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  const role = useFamilyRole(family, getToken, personId !== null && kind === 'waiting');
  // (in the value below) a card of another person is never left on screen: until the controller has answered for this person the view is loading
  const mayConfirm = role === 'loading' || role === null || personId === null ? null : canEditCard(role, personId, pc?.ownId ?? null);
  const personName = pc?.people.find((p) => p.id === personId)?.name ?? '';
  const value = useMemo<SummaryContextValue>(() => ({ personId, personName, view: personId !== null && st.personId === personId ? st.view : { kind: 'loading' }, online, retry: controller.retry, mayConfirm, trendHref }), [personId, personName, st, online, controller, mayConfirm, trendHref]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** A provider with ready values, for a host that already holds them (tests, previews). */
export function SummaryValue({ value, children }: { value: SummaryContextValue; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
