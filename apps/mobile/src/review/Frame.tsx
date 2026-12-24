import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { BackButton, Screen, Title, useColors, useScale } from '../kit.tsx';
import { Snack } from './Notices.tsx';
import { AiChip, CropPicture, useCrop } from './parts.tsx';
import type { Pictures } from './pictures.ts';
import { progressLine, reportTitle } from './words.ts';

/** What VR-2 and VR-4 share: Back, title, progress, report line, the picture (the page clipped to the row), then the screen's own content and its buttons, all in one scroll. The buttons are never pinned (design, 23 Dec 2026):
 * the picture must not be squeezed by them. Only the snackbar stays at the bottom, so Undo needs no scrolling; its place stays after it has gone. Each value is a new screen (keyed in ReviewHost), so it opens at the top. */
export function ValueFrame(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null;
  title: string; titleId: string; children: ReactNode; /** The answer buttons, after the content. */ bar: ReactNode; footer: ReactNode; onBack: () => void; onPicture?: (k: 'loading' | 'ready' | 'failed') => void;
  /** Given: the screen shows "Part of the row is hidden" itself, under what was read. */
  onHidden?: (hidden: boolean) => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [retry, setRetry] = useState(0);
  const crop = useCrop(p.pictures, p.value, retry);
  useEffect(() => { p.onPicture?.(crop.k); }, [crop.k]); // eslint-disable-line react-hooks/exhaustive-deps
  const progress = useRef<ComponentRef<typeof Text>>(null);
  const seen = useRef(p.state.focusSeq);
  useEffect(() => {
    if (p.state.focusSeq === seen.current) return;
    seen.current = p.state.focusSeq;
    const h = progress.current ? findNodeHandle(progress.current as never) : null;
    if (h) AccessibilityInfo.setAccessibilityFocus(h);
  }, [p.state.focusSeq]);
  useEffect(() => {
    if (p.state.focus !== 'progress') return;
    const h = progress.current ? findNodeHandle(progress.current as never) : null;
    if (h) AccessibilityInfo.setAccessibilityFocus(h);
  }, [p.value.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const prog = p.state.progress;
  const name = p.personName ?? '';
  // the last message shown on this screen: each value is a new screen (keyed), so it is forgotten with the value
  const [last, setLast] = useState(p.state.snackbar);
  if (p.state.snackbar && p.state.snackbar !== last) setLast(p.state.snackbar);
  return (
    <Screen header={<BackButton testID="review-check-back" onPress={p.onBack} />} footer={p.state.snackbar || last ? <Snack state={p.state} store={p.store} kept={last} /> : undefined}>
      <Title testID={p.titleId} focus>{p.title}</Title>
      <Text ref={progress} testID="review-check-progress" accessibilityLiveRegion="polite" style={[sc.body, { color: c.onSurfaceVariant, marginBottom: 8 }]}>{prog ? progressLine(t, prog) : ''}</Text>
      <Text testID="review-check-report" style={[sc.body, { color: c.onSurfaceVariant }]}>{p.personName ? t('review.check.report', { report: reportTitle(t, p.docDate), name }) : reportTitle(t, p.docDate)}</Text>
      <CropPicture state={crop} alt={t('review.crop.alt', { text: p.value.rawText })} onHidden={p.onHidden} onRetry={() => setRetry((n) => n + 1)} />
      <AiChip origin={p.value.origin} />
      {p.children}
      {p.bar}
      {p.footer}
    </Screen>
  );
}
