import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore } from '@fhr/core';
import { radius, size, space, type } from '@fhr/ui';
import { Banner, Body, Button, useColors, useScale } from '../kit.tsx';
import { snackWords } from './words.ts';

/** What the person is told about the save: saving, offline, failed (with Try again), not waiting any more, not allowed, too many. Fixed words only. */
export function SaveNotices({ state, store, online, inDialog = false }: { state: ReviewState; store: ReviewStore; online: boolean; inDialog?: boolean }) {
  const { t } = useTranslation();
  const pr = state.problem;
  return (
    <View>
      {state.saving ? <Body testID="review-saving" live>{t('review.saving')}</Body> : null}
      {!online ? <Body testID="review-offline-reason" muted>{t('review.offlineSave')}</Body> : null}
      {pr === 'saveError' ? <><Banner error testID="review-save-error">{t('review.saveFailed')}</Banner><Button kind="outlined" testID="review-save-retry" label={t('common.tryAgain')} onPress={() => void store.retrySave()} /></> : null}
      {pr === 'gone' ? <Body testID="review-gone" live>{t('review.gone')}</Body> : null}
      {pr === 'refused' ? <Banner error testID="review-refused">{t('review.refused')}</Banner> : null}
      {pr === 'limit' ? <Banner error testID="review-limit">{t('review.limit')}</Banner> : null}
      {!inDialog && state.lastFailed ? <Banner error testID="review-last-failed">{t('review.lastFailed')}</Banner> : null}
    </View>
  );
}

/** "Marked as matching. Undo": Undo only for the two held answers; "Value changed." has none. Sits above the buttons, never over them.
 * `kept`: the message this screen showed last. When it goes, a copy that is neither seen, read nor pressable holds its size, so nothing above the pinned bar moves (design section 152). */
export function Snack({ state, store, kept }: { state: ReviewState; store: ReviewStore; kept?: ReviewState['snackbar'] }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const s = state.snackbar;
  const spoken = s ? [snackWords(t, s.kind), s.undo ? t('common.undo') : ''].filter(Boolean).join(' ') : '';
  // "Marked as matching. Undo" is spoken when it appears (a live region added with its text is not read)
  useEffect(() => { if (spoken) AccessibilityInfo.announceForAccessibility(spoken); }, [s?.seq, spoken]);
  const shown = s ?? kept;
  if (!shown) return null;
  const gone = !s;
  const press = { minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center' as const, paddingHorizontal: space[3] };
  const undo = <Text style={[sc.label, { color: c.surface, fontWeight: '700' }]}>{t('common.undo')}</Text>;
  return (
    <View accessibilityElementsHidden={gone} importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'} pointerEvents={gone ? 'none' : 'auto'} style={{ opacity: gone ? 0 : 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', marginBottom: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: c.onSurface }}>
      <Text testID={gone ? undefined : 'review-snackbar'} accessibilityLiveRegion={gone ? 'none' : 'polite'} style={[sc.body, { flex: 1, flexBasis: type.body.size * 10, color: c.surface }]}>{snackWords(t, shown.kind)}</Text>
      {!shown.undo ? null : gone ? <View style={press}>{undo}</View> : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.undo')} testID="review-undo" onPress={() => store.undo()} style={press}>{undo}</Pressable>
      )}
    </View>
  );
}
