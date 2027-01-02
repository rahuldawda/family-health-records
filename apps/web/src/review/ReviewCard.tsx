import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { countCardMayWait, countsSending, log, type FamilyApi, type PersonChoiceController } from '@fhr/core';
import { useSteady } from '../home/steady.ts';
import { Icon } from '../look/Icon.tsx';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { reviewApi } from './api.ts';
import { setCardShown, useResultsFailed, useWaitingPanel } from './card-shown.ts';
import { cacheCounts, cachedCounts, mayAnswer, openValuesToCheck, useReviewAccess } from './access.ts';

/** What was read, and for whom: it is only ever shown under that person. */
type Counts = { personId: string; waiting: number; checked: number } | { personId: string; failed: true } | null;
// what the card draws: nothing, the failed state, or the number of values that wait
const NOTHING = 0;
const FAILED = -1;
const parse = (key: string): [string, number] => { const at = key.lastIndexOf('|'); return [key.slice(0, at), Number(key.slice(at + 1))]; };
/** Home's "Values to check" card (STORY-013 AC8, NAVIGATION 11.4 state 4): shown only when some of the Home person's values wait, some were checked, and the reader may answer for that person. Nothing is drawn until the counts are known. */
export function ReviewCard(p: { look: 'standard' | 'calm'; /** One text button in the page's top line, "6 values to check" (STORY-133, on a laptop). */ line?: boolean; choice?: PersonChoiceController; token: () => Promise<string | null>; online: boolean; family?: FamilyApi; /** Told the person whose counts say they have no value at all, else null. */ onEmptyFor?: (personId: string | null) => void; /** STORY-120: told the person whose count has answered or failed, so that Home draws its results together. */ onAnswered?: (personId: string) => void }) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(p.choice);
  const role = useReviewAccess(p.family, p.token, !!p.family);
  const personId = p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null;
  const known = personId ? cachedCounts(personId) : undefined;
  const [counts0, setCounts] = useState<Counts>(null);
  // after a change of person, what was kept for the last one is not used
  const counts: Counts = counts0 && counts0.personId === personId ? counts0 : personId && known ? { personId, ...known } : null;
  const [again, setAgain] = useState(0);
  // "Try again" on its way, for this person: the box stays until the answer, so that nothing below it moves twice
  const [retrying, setRetrying] = useState<string | null>(null);
  const busy = retrying === personId && p.online;
  // failed answers for this person: the box does not change when one more fails, so each is said again
  const [failures, setFailures] = useState<{ personId: string; times: number } | null>(null);
  const times = failures && failures.personId === personId ? failures.times : 0;
  const getToken = p.token;
  // a read made while an answer is on its way could be counted twice with it: it waits for the answer (the kept count is drawn meanwhile)
  const sending = useSyncExternalStore(countsSending.subscribe, countsSending.sending, countsSending.sending);
  // read every time the card comes on screen: a value checked elsewhere or a new report changes the numbers. The kept ones are drawn meanwhile.
  useEffect(() => {
    if (!personId || !p.online || countsSending.sending()) return;
    let live = true;
    const failed = () => { setCounts({ personId, failed: true }); setFailures((f) => ({ personId, times: f && f.personId === personId ? f.times + 1 : 1 })); };
    void (async () => {
      const token = await getToken();
      const r = token ? await reviewApi.counts(token, personId) : null;
      if (!live) return;
      setRetrying(null);
      if (r && r.ok) { cacheCounts(personId, { waiting: r.waiting, checked: r.checked }); setCounts({ personId, waiting: r.waiting, checked: r.checked }); }
      else { log('review_load_failed'); if (!cachedCounts(personId)) failed(); } // a read that could not be made changes nothing already drawn
    })().catch(() => { if (!live) return; setRetrying(null); if (!cachedCounts(personId)) failed(); });
    return () => { live = false; };
  }, [personId, getToken, p.online, again, sending]);
  const emptyFor = counts && !('failed' in counts) && counts.waiting + counts.checked === 0 ? counts.personId : null;
  const { onEmptyFor } = p;
  useEffect(() => { onEmptyFor?.(emptyFor); }, [emptyFor, onEmptyFor]);
  const answers = !!personId && role !== 'loading' && role !== null && mayAnswer(personId);
  // offline nothing is read, so there is nothing to wait for
  const answeredFor = personId && (role !== 'loading' || !p.family) && (counts !== null || !p.online) ? personId : null;
  const { onAnswered } = p;
  useEffect(() => { if (answeredFor) onAnswered?.(answeredFor); }, [answeredFor, onAnswered]);
  // the summary's waiting panel says the same and has its own "Check them"
  const panelShown = useWaitingPanel(personId);
  // the results came after they had failed: the count, which was silent, is asked for again
  const resultsFailed = useResultsFailed(personId);
  const [hadFailed, setHadFailed] = useState(resultsFailed);
  if (hadFailed !== resultsFailed) { setHadFailed(resultsFailed); if (!resultsFailed) setAgain((n) => n + 1); }
  const due = !personId || !answers || panelShown || !counts ? NOTHING : 'failed' in counts ? FAILED : counts.waiting >= 1 && counts.checked >= 1 ? counts.waiting : NOTHING;
  // it arrives above other buttons: while a press lasts what is drawn stays, for the same person and only while they may still answer
  const [drawnFor, drawn] = parse(useSteady(`${personId ?? ''}|${due}`, (d, n) => countCardMayWait(d, n, answers)));
  const showsFor = drawn > 0 ? drawnFor : null;
  useEffect(() => { setCardShown(showsFor); return () => setCardShown(null); }, [showsFor]);
  if (!personId || drawnFor !== personId || drawn === NOTHING) return null;
  if (p.line && drawn === FAILED && resultsFailed) return null;
  const tryAgain = () => { if (!busy) { setRetrying(personId); setAgain((n) => n + 1); } };
  if (p.line) {
    return drawn === FAILED
      ? <span className="look-entry" role="alert" data-testid="review-card-error"><span key={times} className="look-note look-note--ink2">{t('common.loadFailed')}</span><button type="button" className="look-button look-button--text" data-testid="review-card-retry" aria-disabled={busy} onClick={tryAgain}>{t('common.tryAgain')}</button></span>
      : <span data-testid="review-card"><button type="button" className="look-button look-button--text" data-testid="review-card-check" onClick={() => openValuesToCheck(personId)}><span data-testid="review-card-count">{t('review.card.count', { count: drawn })}</span><Icon name="chevron-right" small /></button></span>;
  }
  if (drawn === FAILED) {
    return (
      <section className="review-card" data-testid="review-card" aria-labelledby="review-card-title">
        <h2 id="review-card-title" data-testid="review-card-title">{t('review.card.title')}</h2>
        <div role="alert" data-testid="review-card-error"><p key={times}>{t('common.loadFailed')}</p><button type="button" className="btn btn-outlined" data-testid="review-card-retry" aria-disabled={busy} onClick={tryAgain}>{t('common.tryAgain')}</button></div>
      </section>
    );
  }
  // Calm: one button that says how many (docs/design/look: 20-calm-home)
  if (p.look === 'calm') {
    return (
      <div className="review-card review-card--calm" data-testid="review-card">
        <button type="button" className="btn btn-outlined" data-testid="review-card-check" onClick={() => openValuesToCheck(personId)}><span data-testid="review-card-count">{t('review.card.checkCount', { count: drawn })}</span><Icon name="chevron-right" small /></button>
      </div>
    );
  }
  return (
    <section className="review-card" data-testid="review-card" aria-labelledby="review-card-title">
      <h2 id="review-card-title" data-testid="review-card-count">{t('review.card.count', { count: drawn })}</h2>
      <button type="button" className="btn btn-outlined" data-testid="review-card-check" onClick={() => openValuesToCheck(personId)}>{t('review.card.check', { count: drawn })}</button>
    </section>
  );
}
