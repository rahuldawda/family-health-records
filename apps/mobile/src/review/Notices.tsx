import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { Banner, Body, Button, useColors, useScale } from '../kit.tsx';
import { useWordsRoom } from '../text-scale.tsx';
import { snackWords } from './words.ts';
import { stillPress } from '../still-press.ts';
import { useRegular, useRadius } from '../regular-sizes.tsx';

/** What the person is told about the save: saving, offline, failed (with Try again), not waiting any more, not allowed, too many. Fixed words only.
 * `below`: they stand under the answer buttons, as on the web, so they never push those down (design sections 154 and 159). The sheet keeps its own layout. */
export function SaveNotices({ state, store, online, inDialog = false, below = false }: { state: ReviewState; store: ReviewStore; online: boolean; inDialog?: boolean; below?: boolean }) {
  const { t } = useTranslation();
  const pr = state.problem;
  const last = !inDialog && state.lastFailed;
  if (below && !state.saving && online && !last && pr !== 'saveError' && pr !== 'gone' && pr !== 'refused' && pr !== 'limit') return null;
  const tight = below;
  return (
    <View testID={below ? 'review-notices' : undefined} style={below ? { marginTop: space[2], rowGap: space[2] } : null}>
      {state.saving ? <Body testID="review-saving" live tight={tight}>{t('review.saving')}</Body> : null}
      {!online ? <Body testID="review-offline-reason" muted tight={tight}>{t('review.offlineSave')}</Body> : null}
      {pr === 'saveError' ? <><Banner error testID="review-save-error" tight={tight}>{t('review.saveFailed')}</Banner><Button kind="outlined" testID="review-save-retry" tight={tight} label={t('common.tryAgain')} onPress={() => void store.retrySave()} /></> : null}
      {pr === 'gone' ? <Body testID="review-gone" live tight={tight}>{t('review.gone')}</Body> : null}
      {pr === 'refused' ? <Banner error testID="review-refused" tight={tight}>{t('review.refused')}</Banner> : null}
      {pr === 'limit' ? <Banner error testID="review-limit" tight={tight}>{t('review.limit')}</Banner> : null}
      {last ? <Banner error testID="review-last-failed" tight={tight}>{t('review.lastFailed')}</Banner> : null}
    </View>
  );
}

/** "Marked as matching. Undo": Undo only for the two held answers; "Value changed." has none. Sits above the buttons, never over them. */
export function Snack({ state, store }: { state: ReviewState; store: ReviewStore }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const s = state.snackbar;
  const room = useWordsRoom(useRegular().type.body.size * 10);
  const spoken = s ? [snackWords(t, s.kind), s.undo ? t('common.undo') : ''].filter(Boolean).join(' ') : '';
  // "Marked as matching. Undo" is spoken when it appears (a live region added with its text is not read)
  useEffect(() => { if (spoken) AccessibilityInfo.announceForAccessibility(spoken); }, [s?.seq, spoken]);
  if (!s) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', marginBottom: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: c.onSurface }}>
      <Text testID="review-snackbar" accessibilityLiveRegion="polite" style={[sc.body, room, { color: c.surface }]}>{snackWords(t, s.kind)}</Text>
      {s.undo ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.undo')} testID="review-undo" {...stillPress(() => store.undo())} style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
          <Text style={[sc.label, { color: c.surface, fontWeight: '700' }]}>{t('common.undo')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
