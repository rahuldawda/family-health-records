import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { BackButton, Screen, Title, useColors, useScale } from '../kit.tsx';
import { Snack } from './Notices.tsx';
import { AiChip, CropPicture, useCrop, useStill } from './parts.tsx';
import type { Pictures } from './pictures.ts';
import { progressLine, reportTitle } from './words.ts';

/** What VR-2 and VR-4 share: Back, title, progress, report line, the picture (the page clipped to the row), then the screen's own content and its buttons, all in one scroll. The buttons are never pinned (design, 23 Dec 2026):
 * the picture must not be squeezed by them. Only the snackbar stays at the bottom, so Undo needs no scrolling; when it goes, its bar goes and leaves only room at the end of the scroll. Each value is a new screen (keyed in ReviewHost), so it opens at the top. */
export function ValueFrame(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null;
  title: string; titleId: string; children: ReactNode; /** The answer buttons, after the content. */ bar: ReactNode; /** The notices, under the buttons. */ after?: ReactNode; footer: ReactNode; onBack: () => void; onPicture?: (k: 'loading' | 'ready' | 'failed') => void;
  /** Tells the parent whether the value and everything about its picture have stood still long enough for an answer (design section 157). */
  onStill?: (still: boolean) => void;
  /** Given: the screen shows "Part of the row is hidden" itself, under what was read. */
  onHidden?: (hidden: boolean) => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [retry, setRetry] = useState(0);
  const crop = useCrop(p.pictures, p.value, retry);
  // the picture counts as loading until it, its buttons and the hidden-row line stand in place (design section 155): the answers wait for that
  const [settled, setSettled] = useState(false);
  const kind = settled ? crop.k : 'loading';
  useEffect(() => { p.onPicture?.(kind); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // the value came on screen when this mounted; after that, every move of the picture, its buttons or the hidden-row line starts the wait again (design section 157)
  const [place, setPlace] = useState('');
  const still = useStill(place);
  useEffect(() => { p.onStill?.(still); }, [still]); // eslint-disable-line react-hooks/exhaustive-deps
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
  return (
    <Screen header={<BackButton testID="review-check-back" onPress={p.onBack} />} keepBarRoom footer={p.state.snackbar ? <Snack state={p.state} store={p.store} /> : undefined}>
      <Title testID={p.titleId} focus>{p.title}</Title>
      <Text ref={progress} testID="review-check-progress" accessibilityLiveRegion="polite" style={[sc.body, { color: c.onSurfaceVariant, marginBottom: 8 }]}>{prog ? progressLine(t, prog) : ''}</Text>
      <Text testID="review-check-report" style={[sc.body, { color: c.onSurfaceVariant }]}>{p.personName ? t('review.check.report', { report: reportTitle(t, p.docDate), name }) : reportTitle(t, p.docDate)}</Text>
      <CropPicture state={crop} alt={t('review.crop.alt', { text: p.value.rawText })} onHidden={p.onHidden} onSettled={setSettled} onPlace={setPlace} onRetry={() => setRetry((n) => n + 1)} />
      <AiChip origin={p.value.origin} />
      {p.children}
      {p.bar}
      {p.after}
      {p.footer}
    </Screen>
  );
}
