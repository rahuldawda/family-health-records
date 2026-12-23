import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { log, type FamilyApi, type PersonChoiceController } from '@fhr/core';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { reviewApi } from './api.ts';
import { setCardShown, useWaitingPanel } from './card-shown.ts';
import { cacheCounts, cachedCounts, mayAnswer, openValuesToCheck, useReviewAccess } from './access.ts';

/** What was read, and for whom: it is only ever shown under that person. */
type Counts = { personId: string; waiting: number; checked: number } | { personId: string; failed: true } | null;
/** Home's "Values to check" card (STORY-013 AC8, NAVIGATION 11.4 state 4): shown only when some of the Home person's values wait, some were checked, and the reader may answer for that person. Nothing is drawn until the counts are known. */
export function ReviewCard(p: { look: 'standard' | 'calm'; choice?: PersonChoiceController; token: () => Promise<string | null>; online: boolean; family?: FamilyApi; /** Told the person whose counts say they have no value at all, else null. */ onEmptyFor?: (personId: string | null) => void }) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(p.choice);
  const role = useReviewAccess(p.family, p.token, !!p.family);
  const personId = p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null;
  const known = personId ? cachedCounts(personId) : undefined;
  const [counts0, setCounts] = useState<Counts>(null);
  // after a change of person, what was kept for the last one is not used
  const counts: Counts = counts0 && counts0.personId === personId ? counts0 : personId && known ? { personId, ...known } : null;
  const [again, setAgain] = useState(0);
  const getToken = p.token;
  // read every time the card comes on screen: a value checked elsewhere or a new report changes the numbers. The kept ones are drawn meanwhile.
  useEffect(() => {
    if (!personId || !p.online) return;
    let live = true;
    void (async () => {
      const token = await getToken();
      const r = token ? await reviewApi.counts(token, personId) : null;
      if (!live) return;
      if (r && r.ok) { cacheCounts(personId, { waiting: r.waiting, checked: r.checked }); setCounts({ personId, waiting: r.waiting, checked: r.checked }); }
      else { log('review_load_failed'); if (!cachedCounts(personId)) setCounts({ personId, failed: true }); } // a read that could not be made changes nothing already drawn
    })().catch(() => { if (live && !cachedCounts(personId)) setCounts({ personId, failed: true }); });
    return () => { live = false; };
  }, [personId, getToken, p.online, again]);
  const emptyFor = counts && !('failed' in counts) && counts.waiting + counts.checked === 0 ? counts.personId : null;
  const { onEmptyFor } = p;
  useEffect(() => { onEmptyFor?.(emptyFor); }, [emptyFor, onEmptyFor]);
  const answers = !!personId && role !== 'loading' && role !== null && mayAnswer(personId);
  const showsFor = answers && counts && !('failed' in counts) && counts.waiting >= 1 && counts.checked >= 1 ? counts.personId : null;
  useEffect(() => { setCardShown(showsFor); return () => setCardShown(null); }, [showsFor]);
  // the summary's waiting panel says the same and has its own "Check them"
  const panelShown = useWaitingPanel(personId);
  if (!personId || !answers || panelShown) return null;
  if (counts && 'failed' in counts) {
    return (
      <section className="review-card" data-testid="review-card" aria-labelledby="review-card-title">
        <h2 id="review-card-title" data-testid="review-card-title">{t('review.card.title')}</h2>
        <div role="alert" data-testid="review-card-error"><p>{t('common.loadFailed')}</p><button type="button" className="btn btn-outlined" data-testid="review-card-retry" onClick={() => { setCounts(null); setAgain((n) => n + 1); }}>{t('common.tryAgain')}</button></div>
      </section>
    );
  }
  if (!counts || counts.waiting < 1 || counts.checked < 1) return null;
  return (
    <section className="review-card" data-testid="review-card" aria-labelledby="review-card-title">
      <h2 id="review-card-title" data-testid="review-card-title">{t('review.card.title')}</h2>
      <p data-testid="review-card-count">{t('review.card.count', { count: counts.waiting })}</p>
      <button type="button" className="btn btn-outlined" data-testid="review-card-check" onClick={() => openValuesToCheck(personId)}>{t('review.card.check')}</button>
    </section>
  );
}
