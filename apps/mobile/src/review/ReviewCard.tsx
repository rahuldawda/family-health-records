import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { countCardMayWait, countsSending, log, type FamilyApi, type PersonChoiceController } from '@fhr/core';
import { space } from '@fhr/ui';
import { useLook } from '../look.ts';
import { useRadius } from '../regular-sizes.tsx';
import { Banner, Button, useColors, useScale } from '../kit.tsx';
import { useSteady } from '../home/steady.ts';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { cacheCounts, cachedCounts, mayAnswer, openValuesToCheck, useReviewAccess } from './access.ts';
import { reviewApi } from './api.ts';
import { setCardShown, useWaitingPanel } from './card-shown.ts';
import { CheckLine, LoadState } from '../LoadState.tsx';
import { useSummary } from '../summary/SummaryProvider.tsx';

/** What was read, and for whom: it is only ever shown under that person. */
type Counts = { personId: string; waiting: number; checked: number } | { personId: string; failed: true } | null;
// what the card draws: nothing, the failed state, or the number of values that wait
const NOTHING = 0;
const FAILED = -1;
const parse = (key: string): [string, number] => { const at = key.lastIndexOf('|'); return [key.slice(0, at), Number(key.slice(at + 1))]; };
/** Home's "Values to check" card (STORY-013 AC8, NAVIGATION 11.4 state 4): shown only when some of the Home person's values wait, some were checked, and the reader may answer for that person. Nothing is drawn until the counts are known. */
export function ReviewCard(p: { look: 'standard' | 'calm'; choice?: PersonChoiceController; token: () => Promise<string | null>; online: boolean; family?: FamilyApi; /** Told the person whose counts say they have no value at all, else null. */ onEmptyFor?: (personId: string | null) => void; /** STORY-120: told the person whose count has answered or failed, so that Home draws its results together. */ onAnswered?: (personId: string) => void }) {
  const radius = useRadius();
  const look = useLook() && p.look === 'standard';
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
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
  // Home says "This did not load." once: while the results failed too, only they say it, and a count that failed is read again when they are back
  const view = useSummary()?.view.kind;
  const resultsFailed = view === 'error' || view === 'offline';
  const resultsHadFailed = useRef(false);
  useEffect(() => { if (resultsHadFailed.current && !resultsFailed) setAgain((n) => n + 1); resultsHadFailed.current = resultsFailed; }, [resultsFailed]);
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
  const due = !personId || !answers || panelShown || !counts ? NOTHING : 'failed' in counts ? FAILED : counts.waiting >= 1 && counts.checked >= 1 ? counts.waiting : NOTHING;
  // it arrives above other buttons: while a press lasts what is drawn stays, for the same person and only while they may still answer
  const [drawnFor, drawn] = parse(useSteady(`${personId ?? ''}|${due}`, (d, n) => countCardMayWait(d, n, answers)));
  const showsFor = drawn > 0 ? drawnFor : null;
  useEffect(() => { setCardShown(showsFor); return () => setCardShown(null); }, [showsFor]);
  // the first failure is said by the banner's live region as it appears; TalkBack hears nothing when the same words stay, so later ones are announced
  const failedShown = drawn === FAILED && drawnFor === personId;
  const said = failedShown ? t('common.loadFailed') : '';
  useEffect(() => { if (said !== '' && times > 1) AccessibilityInfo.announceForAccessibility(said); }, [said, times]);
  if (!personId || drawnFor !== personId || drawn === NOTHING) return null;
  const frame = { marginVertical: space[4], padding: space[4], borderRadius: radius.md, backgroundColor: c.surfaceContainer } as const;
  if (drawn === FAILED && look) return resultsFailed ? null : (
    <View testID="review-card" style={{ width: '100%' }}><LoadState testID="review-card-error" retryTestID="review-card-retry" disabled={busy} onRetry={() => { if (!busy) { setRetrying(personId); setAgain((n) => n + 1); } }} /></View>
  );
  if (drawn === FAILED) {
    return (
      <View testID="review-card" accessibilityRole="summary" style={frame}>
        <Text testID="review-card-title" accessibilityRole="header" style={[sc.heading, { color: c.onSurface }]}>{t('review.card.title')}</Text>
        <View testID="review-card-error"><Banner error>{t('common.loadFailed')}</Banner></View>
        <Button kind="outlined" testID="review-card-retry" label={t('common.tryAgain')} disabled={busy} onPress={() => { if (!busy) { setRetrying(personId); setAgain((n) => n + 1); } }} />
      </View>
    );
  }
  if (look) return (
    <View testID="review-card"><CheckLine count={drawn} testID="review-card-check" countTestID="review-card-count" onPress={() => openValuesToCheck(personId)} /></View>
  );
  return (
    <View testID="review-card" accessibilityRole="summary" style={frame}>
      <Text testID="review-card-count" accessibilityRole="header" style={[sc.heading, { color: c.onSurface, marginTop: 0 }]}>{t('review.card.count', { count: drawn })}</Text>
      <Button kind="outlined" testID="review-card-check" label={t('review.card.check', { count: drawn })} onPress={() => openValuesToCheck(personId)} />
    </View>
  );
}
