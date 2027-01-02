import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { doneKind, type ReviewState, type ReviewStore } from '@fhr/core';
import { space } from '@fhr/ui';
import { Banner, BackButton, Body, Button, Screen, Title, useColors, useScale } from '../kit.tsx';
import { Snack } from './Notices.tsx';
import { checkedLine, reportTitle, sizeLine } from './words.ts';
import { useRegular, useRadius } from '../regular-sizes.tsx';
import { Icon } from '../Icon.tsx';

const CHECK = '\u2713';

function Row({ testID, children, onPress }: { testID: string; children: ReactNode; onPress: () => void }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const row = useRegular(sc.calm).row;
  if (sc.look) return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2] }}>
      <View style={{ flexGrow: 1, flexShrink: 1 }}>{children}</View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginLeft: space[3] }}><Icon name="next" small color={c.ink3} /></View>
    </Pressable>
  );
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={{ minHeight: row, justifyContent: 'center', paddingVertical: space[2], paddingHorizontal: space[3], marginBottom: space[2], borderWidth: 2, borderRadius: radius.md, borderColor: c.outlineVariant }}>
      {children}
    </Pressable>
  );
}

export interface ValuesToCheckProps {
  state: ReviewState; store: ReviewStore; personName: string | null; forName: string; canAnswer: boolean; online: boolean;
  onBack: () => void; onDone: () => void; onSeeTrends: () => void; footer: ReactNode;
  /** Opens the page that checks this whole report (STORY-127); left out for someone who may not answer. */
  onReport?: (documentId: string) => void;
}

/** VR-1 Values to check: the chosen person's waiting values, by report; "Start checking" is pinned at the bottom. */
export function ValuesToCheck(p: ValuesToCheckProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const s = p.state;
  const q = s.queue;
  const checkedAny = q.counts.checked > 0 || s.answered > 0;
  const done = s.status === 'ready' && q.counts.waiting === 0;
  const skipped = s.skipped.length;
  const kind = done ? doneKind(s) : null;
  const body = (
    <>
      <Title testID="review-title" focus>{t('review.title')}</Title>
      {s.status === 'loading' || s.status === 'idle' ? <Body testID="review-loading" live>{t('review.loading')}</Body> : null}
      {s.status === 'error' ? <><Banner error testID="review-error">{t('common.loadFailed')}</Banner><Button kind="outlined" testID="review-retry" label={t('common.tryAgain')} onPress={() => void p.store.retry()} /></> : null}
      {s.status === 'offline' ? <View testID="review-offline"><Body>{t('review.offline')}</Body><Body muted>{t('review.offlineLine')}</Body><Button kind="outlined" testID="review-retry" label={t('common.tryAgain')} onPress={() => void p.store.retry()} /></View> : null}
      {s.status === 'ready' && s.lastFailed ? <Banner error testID="review-last-failed">{t('review.lastFailed')}</Banner> : null}
      {done && p.personName ? <Body testID="review-person" muted>{t('review.person', { name: p.personName })}</Body> : null}
      {done ? (
        <View testID="review-done" accessibilityLiveRegion="polite">
          <Text style={[sc.heading, { color: c.onSurface }]}>{kind === 'none' ? t('review.done.none') : <><Text importantForAccessibility="no" accessibilityElementsHidden>{CHECK} </Text>{t('review.done.title')}</>}</Text>
          {kind === 'some' ? <Body>{t('review.done.lineSome')}</Body> : null}
          <Button kind="primary" testID="review-see-trends" label={t('review.done.trends')} onPress={p.onSeeTrends} />
          <Button kind="outlined" testID="review-done-close" label={t('review.done.close')} onPress={p.onDone} />
        </View>
      ) : null}
      {s.status === 'ready' && !done ? (
        <>
          <Text testID="review-size" style={[sc.look ? sc.body : sc.title, { color: c.onSurface, fontWeight: sc.look ? '500' : '700', marginBottom: space[2] }]}>{sizeLine(t, q.counts.waiting, q.counts.reports)}</Text>
          {p.personName ? <Body testID="review-person" muted>{t('review.person', { name: p.personName })}</Body> : null}
          {q.counts.waiting >= 5 ? <Body testID="review-explain" muted>{t('review.explain')}</Body> : null}
          <View testID="review-list">
            {q.reports.map((r) => (
              <Row key={r.documentId} testID={`review-report-${r.documentId}`} onPress={() => { if (p.onReport) p.onReport(r.documentId); else p.store.start(r.documentId); }}>
                <Text style={[sc.body, { color: c.onSurface, fontWeight: sc.look ? '400' : '700' }]}>{reportTitle(t, r.date)}</Text>
                <Text style={[sc.body, { color: c.onSurfaceVariant }]}>{checkedLine(t, r)}</Text>
              </Row>
            ))}
          </View>
          {skipped > 0 ? <Row testID="review-skipped" onPress={() => p.store.openSkipped()}><Text style={[sc.body, { color: c.onSurface, fontWeight: '700' }]}>{t('review.skipped', { count: skipped })}</Text><Text style={[sc.body, { color: c.onSurfaceVariant }]}>{t('review.skippedLine')}</Text></Row> : null}
          {q.counts.unreadable > 0 ? <Row testID="review-unreadable" onPress={() => p.store.openUnreadable()}><Text style={[sc.body, { color: c.onSurface }]}>{t('review.unreadable', { count: q.counts.unreadable })}</Text></Row> : null}
          {checkedAny ? <Body testID="review-progress" muted>{t('review.progress', { checked: q.counts.checked, left: q.counts.waiting })}</Body> : null}
          {!p.canAnswer ? <Body testID="review-readonly" muted>{t('review.onlyThese', { name: p.forName })}</Body> : null}
        </>
      ) : null}
      {p.footer}
    </>
  );
  const start = s.status === 'ready' && !done && p.canAnswer
    ? <Button kind="primary" testID="review-start" label={checkedAny ? t('review.carryOn') : t('review.start')} onPress={() => { const first = q.reports[0]; if (p.onReport && first) p.onReport(first.documentId); else p.store.start(); }} />
    : undefined;
  return (
    <Screen header={<BackButton testID="review-back" onPress={p.onBack} />} footer={start || s.snackbar ? <>{<Snack state={s} store={p.store} />}{start}</> : undefined}>
      {body}
    </Screen>
  );
}
