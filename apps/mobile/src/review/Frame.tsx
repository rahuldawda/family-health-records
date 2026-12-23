import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Text, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { BackButton, Screen, Title, useColors, useScale } from '../kit.tsx';
import { AiChip, CropPicture, useCrop } from './parts.tsx';
import type { Pictures } from './pictures.ts';
import { progressLine, reportTitle } from './words.ts';

/** What VR-2 and VR-4 share: Back, title, progress, report line, the picture (the page clipped to the row), then the screen's own content; the buttons are pinned in the bar, or follow the content at 200% text (Q10). */
export function ValueFrame(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null;
  title: string; titleId: string; children: ReactNode; bar: ReactNode; footer: ReactNode; onBack: () => void; onPicture?: (k: 'loading' | 'ready' | 'failed') => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { fontScale, height } = useWindowDimensions();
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
  // at 200% text the pinned bar would take over a third of the window: it then follows the content, in the same order
  const pinned = fontScale < 1.6 && height > 0;
  const name = p.personName ?? '';
  return (
    <Screen header={<BackButton testID="review-check-back" onPress={p.onBack} />} footer={pinned ? p.bar : undefined}>
      <Title testID={p.titleId} focus>{p.title}</Title>
      <Text ref={progress} testID="review-check-progress" accessibilityLiveRegion="polite" style={[sc.body, { color: c.onSurfaceVariant, marginBottom: 8 }]}>{prog ? progressLine(t, prog) : ''}</Text>
      <Text testID="review-check-report" style={[sc.body, { color: c.onSurfaceVariant }]}>{p.personName ? t('review.check.report', { report: reportTitle(t, p.docDate), name }) : reportTitle(t, p.docDate)}</Text>
      <CropPicture state={crop} alt={t('review.crop.alt', { text: p.value.rawText })} onRetry={() => setRetry((n) => n + 1)} />
      <AiChip origin={p.value.origin} />
      {p.children}
      {pinned ? null : p.bar}
      {p.footer}
    </Screen>
  );
}
