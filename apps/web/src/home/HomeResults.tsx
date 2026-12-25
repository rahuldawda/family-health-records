import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { countsSending, homeResultsReady, type PersonChoiceController } from '@fhr/core';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { useSummary } from '../summary/SummaryProvider.tsx';

/** Whose results have been drawn, per sign-in (its person choice): coming back to Home draws at once, so the card a person returns to is there to take the focus. */
const drawnFor = new WeakMap<object, string>();

/**
 * STORY-120 AC6: what follows the emergency card is drawn once, together. Until then there is one line and nothing to press below it. The parts are mounted meanwhile, hidden, because
 * they do their own reads; `children` is handed the way for the "Values to check" card to say that its count has answered.
 */
export function HomeResults(p: { choice?: PersonChoiceController; hasCard: boolean; /** False until "who may add" has answered. */ addAnswered?: boolean; otherAnswered?: boolean; children: (onCounts: (personId: string) => void) => ReactNode }) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(p.choice);
  const summary = useSummary();
  const [countsFor, setCountsFor] = useState<string | null>(null);
  const personId = p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null;
  const ready = homeResultsReady({ people: p.choice ? pc?.status : undefined, personId, summary, hasCard: p.hasCard, countsFor, addAnswered: p.addAnswered ?? true, otherAnswered: p.otherAnswered });
  if (ready && p.choice && personId) drawnFor.set(p.choice, personId);
  // OD-046: an answer still on its way decides whether "Values to check" stands above the results: they wait for it
  const sending = useSyncExternalStore(countsSending.subscribe, countsSending.sending, countsSending.sending);
  const open = !(sending && p.hasCard) && (ready || (!!p.choice && personId !== null && drawnFor.get(p.choice) === personId));
  return (
    <>
      {open ? null : <p role="status" className="home-results-loading" data-testid="home-results-loading">{t('summary.loading')}</p>}
      <div className="home-results" hidden={!open}>{p.children(setCountsFor)}</div>
    </>
  );
}
