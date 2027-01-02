import { useEffect, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { REVIEW_CONFIG, log, openingStep, padHighlight, rowHidden, rowScrollLeft, answersAfter, settleWhen, type ReviewValue } from '@fhr/core';
import { radius, radius as corners, size, space, typeCalm, typeLook } from '@fhr/ui';
import { Button, useColors, useScale } from '../kit.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';
import { SIGN } from '../signs.tsx';
import { disabledBox, lineBox } from '../disabled-look.ts';
import { PageImage } from '../pages/PageImage.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import type { PagePicture, Pictures } from './pictures.ts';
import { readLabel, readModel } from './words.ts';
import { useWordCut } from '../text-scale.tsx';

const SPARK = '\u2726'; // the mark of the AI chip; the words beside it carry the meaning

/** STORY-014 AC5: the on-device AI label, icon and words, shown when and only when the stored origin says so. */
export function AiChip({ origin }: { origin: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  if (origin !== 'gemini_nano') return null;
  return (
    <View testID="review-ai" accessible accessibilityLabel={t('review.ai')} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginVertical: space[2], paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radius.full, backgroundColor: c.primaryContainer }}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onPrimaryContainer, marginRight: space[2] }]}>{SPARK}</Text>
      <Text style={[sc.body, { color: c.onPrimaryContainer, flexShrink: 1 }]}>{t('review.ai')}</Text>
    </View>
  );
}

/** The read-as block: test, value, unit, the report's range and status, "Unverified". Plain text only (no links, no data detectors); read as one text by TalkBack. */
export function ReadBlock({ value }: { value: ReviewValue }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const m = readModel(t, value);
  const word = m.state === null ? null : m.state === 'high' ? t('status.high') : m.state === 'low' ? t('status.low') : m.state === 'in_range' ? t('status.inRange') : m.state === 'unclear' ? t('status.unclear') : t('status.noRange');
  const reg = useRegular(sc.calm);
  const t2 = sc.calm ? typeCalm : reg.type;
  const label = readLabel(t, m, word);
  const sizeName = sc.calm ? 'calm' : 'standard';
  // Design, sections 146 and 148: a name the phone had to cut inside a word (large text, narrow screen) is drawn again at the body size, medium, with less side space.
  const { cut: tight, onTextLayout } = useWordCut(m.name);
  const nameSize = tight ? t2.body : t2.title;
  return (
    <View testID="review-read" accessible accessibilityLabel={label} style={{ marginVertical: space[3], padding: space[4], ...(tight ? { paddingHorizontal: space[2] } : null), borderRadius: radius.md, backgroundColor: c.surfaceContainer, ...(sc.look ? { padding: 0, paddingHorizontal: 0, backgroundColor: 'transparent' } : null) }}>
      <Text testID="review-read-name" onTextLayout={onTextLayout} style={{ fontSize: nameSize.size, lineHeight: nameSize.lineHeight, fontWeight: tight ? '500' : sc.look ? '400' : '700', color: c.onSurface, marginBottom: sc.look ? space[2] : 0 }}>{m.name}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }}>
        <Text testID="review-read-value" style={{ ...asText(sc.look ? typeLook.hero : t2.value), fontWeight: sc.look ? '400' : '700', fontVariant: ['tabular-nums'], color: c.onSurface }}>{m.value}</Text>
        <Text testID="review-read-unit" style={[sc.body, { marginLeft: space[2], color: c.onSurface }]}>{m.unit}</Text>
      </View>
      <View testID={m.state ? 'review-read-status' : undefined} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: space[2] }}>
        {m.state ? <View style={{ marginRight: space[3] }}><RangeStatus hollow state={m.state} testId="review-read-pill" size={sizeName} /></View> : null}
        <View testID="review-read-unverified"><StatusChip kind="unverified" testId="review-read-unv" size={sizeName} /></View>
      </View>
      {m.range ? <Text testID="review-read-range" style={[sc.body, { color: c.onSurfaceVariant }]}>{m.range}</Text> : null}
    </View>
  );
}

/** "More": a menu with "Not a test result" and "Skip for now" (a sheet; the system Back closes it). 48 dp (Calm 64). */
export function MoreMenu({ disabled, onNotResult, onSkip, buttonId = 'review-more' }: { disabled: boolean; onNotResult: () => void; onSkip?: () => void; buttonId?: string }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('review.more')} accessibilityState={{ disabled, expanded: open }} testID={buttonId} onPress={() => { if (!disabled) setOpen(true); }}
        style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center', alignItems: 'center', marginTop: space[2] }}>
        <Text style={[sc.label, { color: disabled ? c.onSurfaceVariant : c.primary, fontWeight: '700' }]}>{t('review.more')}</Text>
      </Pressable>
      {open ? (
        <Modal transparent animationType="fade" visible onRequestClose={() => setOpen(false)}>
          <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }} onPress={() => setOpen(false)}>
            <View testID="review-more-menu" accessibilityViewIsModal style={{ backgroundColor: c.surfaceContainerHigh, padding: space[4], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}>
              <Button kind="text" testID="review-not-result" label={t('review.notResult')} onPress={() => { setOpen(false); onNotResult(); }} />
              {onSkip ? <Button kind="text" testID="review-skip" label={t('review.skip')} onPress={() => { setOpen(false); onSkip(); }} /> : null}
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

export type CropState = { k: 'loading' } | { k: 'ready'; pic: PagePicture } | { k: 'failed' };
/** Makes the page picture for the value shown (its row is cut by the view, never into a file). The picture of the value before is dropped first. */
export function useCrop(pictures: Pictures, value: ReviewValue | null, retry: number): CropState {
  const [state, setState] = useState<{ id: string; retry: number; s: CropState } | null>(null);
  const id = value?.id ?? null;
  useEffect(() => {
    if (!value || !value.documentId || value.pageNo === null) return;
    let live = true;
    void pictures.crop(value.documentId, value.pageNo, value.bbox).then(
      (pic) => { if (live) setState({ id: value.id, retry, s: { k: 'ready', pic } }); },
      () => { log('review_crop_failed'); if (live) setState({ id: value.id, retry, s: { k: 'failed' } }); },
    );
    return () => { live = false; };
  }, [pictures, id, retry]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!value) return { k: 'loading' };
  if (!value.documentId || value.pageNo === null || !value.bbox) return { k: 'failed' };
  return state && state.id === value.id && state.retry === retry ? state.s : { k: 'loading' };
}

const STEPS = REVIEW_CONFIG.zoomSteps;
/** True once this picture (or its failure) has been shown and painted; false again while another is made. */
function useSettled(kind: CropState['k'], uri: string, shown: boolean): boolean {
  const key = kind === 'loading' ? '' : kind === 'failed' ? 'failed' : uri;
  const [settled, setSettled] = useState('');
  if (key === '' && settled !== '') setSettled('');
  useEffect(() => (key === '' || settled === key ? undefined : settleWhen(kind === 'failed' || shown, () => setSettled(key))), [key, shown, settled]); // eslint-disable-line react-hooks/exhaustive-deps
  return key !== '' && settled === key;
}
/** False until `place` (what stands where on the screen) has stayed the same for the settle time; false again at once when it changes. A new screen starts false (design section 157). */
export function useStill(place: string): boolean {
  const [at, setAt] = useState({ place, still: false });
  if (at.place !== place) setAt({ place, still: false });
  useEffect(() => answersAfter(() => setAt({ place, still: true })), [place]);
  return at.place === place && at.still;
}
/** The row from the paper: the page picture clipped to the crop in a view, at least 140 dp high (Calm 200; 80 on a short, narrow window), with Bigger and Smaller (the same steps as DF-4). */
export function CropPicture({ state, alt, onRetry, extra, onHidden, onSettled, onPlace }: { state: CropState; alt: string; onRetry: () => void; /** Says whether the picture, its buttons and the hidden-row line stand in their place. */ onSettled?: (settled: boolean) => void; /** Changes whenever one of them may have moved. */ onPlace?: (place: string) => void; /** A button of the screen's own, under "Bigger" and "Smaller". */ extra?: ReactNode; /** The screen says "Part of the row is hidden" itself, under what was read (design section 147); without it the line stands under the buttons. */ onHidden?: (hidden: boolean) => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [step, setStep] = useState(0);
  const [w, setW] = useState(0);
  // on a short, narrow window a lower least height in both looks, so that what was read is on screen under the picture (design section 149)
  const { width, height } = useWindowDimensions();
  const min = height < 760 && width < 768 ? 80 : sc.calm ? 200 : 140;
  // opens at the first step at which the row is readable (openingStep); where it stands sideways follows the step (rowScrollLeft)
  const uri = state.k === 'ready' ? state.pic.uri : '';
  const open = state.k === 'ready' && w > 0 ? openingStep((w / state.pic.view.crop.w) * (state.pic.height / state.pic.width) * state.pic.row.h, STEPS) : 0;
  useEffect(() => { setStep(open); }, [uri, open]); // eslint-disable-line react-hooks/set-state-in-effect
  // the box and its content as laid out: the scroll is set from these, never from a guess of the width
  const [scroller, setScroller] = useState<ComponentRef<typeof ScrollView> | null>(null);
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const [hidden, setHidden] = useState(false);
  const row = state.k === 'ready' ? state.pic.view.row : null;
  useEffect(() => {
    const zoom = STEPS[step] ?? 1;
    // wait until the content has the size of this step
    if (!scroller || !row || view <= 0 || Math.abs(content - Math.max(view, w * zoom)) > 2) return;
    const x = rowScrollLeft(row, view, content, zoom);
    scroller.scrollTo({ x, animated: false });
    setHidden(rowHidden(row, view, content, x)); // eslint-disable-line react-hooks/set-state-in-effect
  }, [scroller, uri, step, view, content, w, row?.x, row?.w]); // eslint-disable-line react-hooks/exhaustive-deps
  const partHidden = state.k === 'ready' && hidden;
  useEffect(() => { onHidden?.(partHidden); }, [partHidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loaded, setLoaded] = useState('');
  // the image has loaded, and the area around it has been laid out at the size of this step
  const laidOut = view > 0 && Math.abs(content - Math.max(view, w * (STEPS[step] ?? 1))) <= 2;
  const settled = useSettled(state.k, uri, loaded === uri && laidOut);
  if (state.k === 'loading' && loaded !== '') setLoaded('');
  useEffect(() => { onSettled?.(settled); }, [settled]); // eslint-disable-line react-hooks/exhaustive-deps
  // the line keeps its space once it has been there, so only its first coming moves anything
  const [wasHidden, setWasHidden] = useState(false);
  if (partHidden && !wasHidden) setWasHidden(true);
  const stands = [state.k, settled, loaded === uri, laidOut, w, step, wasHidden].join(' ');
  useEffect(() => { onPlace?.(stands); }, [stands]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = (children: ReactNode) => (
    <View testID="review-crop" accessibilityLabel={t('review.crop.label')} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}
      style={{ minHeight: min, justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.surfaceContainer, overflow: 'hidden', ...(sc.look ? { borderRadius: corners.mark, borderWidth: 1, borderColor: c.edge } : null) }}>{children}</View>
  );
  const small = (sign: keyof typeof SIGN, label: string, testID: string, off: boolean, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} testID={testID} onPress={() => { if (!off) onPress(); }}
      style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center', paddingHorizontal: space[4], marginRight: space[3], borderWidth: 2, borderRadius: radius.lg, borderColor: c.primary, ...(off ? disabledBox(c, false) : null), ...(sc.look ? off ? { borderWidth: 0, paddingVertical: 1, paddingHorizontal: space[4] + 1, backgroundColor: c.hover } : lineBox(c) : null) }}>
      <Text style={[sc.label, { color: off ? (sc.look ? c.ink3 : c.onSurfaceVariant) : c.primary }]}>{sc.calm ? label : SIGN[sign]}</Text>
    </Pressable>
  );
  // "Bigger" and "Smaller" are there from the start, off until there is a picture, so that nothing below moves when it arrives; none when there will be no picture
  const off = state.k !== 'ready';
  const zoom = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space[2] }}>
      {small('bigger', t('review.crop.bigger'), 'review-crop-bigger', off || step >= STEPS.length - 1, () => setStep((s) => Math.min(STEPS.length - 1, s + 1)))}
      {small('smaller', t('review.crop.smaller'), 'review-crop-smaller', off || step <= 0, () => setStep((s) => Math.max(0, s - 1)))}
    </View>
  );
  if (state.k === 'loading') {
    return <View>{box(<Text testID="review-crop-loading" accessibilityLiveRegion="polite" style={[sc.body, { color: c.onSurface, padding: space[4] }]}>{t('review.crop.loading')}</Text>)}{zoom}</View>;
  }
  if (state.k === 'failed') {
    return box(
      <View style={{ padding: space[4] }}>
        <Text testID="review-crop-failed" accessibilityLiveRegion="polite" style={[sc.body, { color: c.onSurface }]}>{t('review.crop.failed')}</Text>
        <Text testID="review-crop-paper" style={[sc.body, { color: c.onSurface }]}>{t('review.crop.paper')}</Text>
        <Button kind="outlined" testID="review-crop-retry" label={t('common.tryAgain')} onPress={onRetry} />
      </View>,
    );
  }
  const { pic } = state;
  const scale = STEPS[step] ?? 1;
  // the crop fills the width at 100 percent; the page picture behind it is `1 / crop width` times wider, offset so only the crop shows
  const cropW = w * scale;
  const pageW = cropW / pic.view.crop.w;
  const pageH = pageW * (pic.height / pic.width);
  const cropH = pic.view.crop.h * pageH;
  return (
    <View>
      {box(
        w === 0 ? null : (
          <ScrollView ref={setScroller} horizontal showsHorizontalScrollIndicator={scale > 1} contentContainerStyle={{ alignItems: 'center' }}
            onLayout={(e) => setView(e.nativeEvent.layout.width)} onContentSizeChange={(cw) => setContent(cw)} scrollEventThrottle={64}
            onScroll={(e) => setHidden(rowHidden(pic.view.row, view, content, e.nativeEvent.contentOffset.x))}>
            <View style={{ width: cropW, height: cropH, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: -pic.view.crop.x * pageW, top: -pic.view.crop.y * pageH, width: pageW }}>
                <PageImage uri={pic.uri} privateDir={pic.privateDir} alt={alt} highlight={padHighlight(pic.row)} onShown={() => setLoaded(uri)} />
              </View>
            </View>
          </ScrollView>
        ),
      )}
      {zoom}
      {extra}
      {/* under all the buttons (design 140): it comes and goes without moving them */}
      {!onHidden && hidden ? <Text testID="review-crop-hidden" style={[sc.body, { color: c.onSurface, marginTop: space[2] }]}>{t('review.crop.hidden')}</Text> : null}
    </View>
  );
}
