import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { REVIEW_CONFIG, log, cropView, openingStep, padHighlight, pictureRoom, rowHidden, rowScrollLeft, answersAfter, settleWhen, type ReviewValue } from '@fhr/core';
import { useWidth } from '../trends/useSize.ts';
import { PageImage } from '../pages/PageImage.tsx';
import { SignButton } from '../SignButton.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { type Crop, type Pictures, type WholePage } from './pictures.ts';
import { readLabel, readModel } from './words.ts';

const AUTO_AWESOME = 'M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z';
const CHECK_CIRCLE = 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z';
export function Icon({ d, className = 'review-icon' }: { d: string; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={d} fill="currentColor" /></svg>;
}
export const CheckCircle = () => <Icon d={CHECK_CIRCLE} />;

/** STORY-014 AC5: the on-device AI label, icon and words, shown when and only when the stored origin says so. */
export function AiChip({ origin }: { origin: string }) {
  const { t } = useTranslation();
  if (origin !== 'gemini_nano') return null;
  return <p className="review-ai" data-testid="review-ai"><Icon d={AUTO_AWESOME} /><span>{t('review.ai')}</span></p>;
}

/** The read-as block (VR-2 region 3): test, value, unit, the report's range and status, "Unverified". Plain text only; read as one group by a screen reader. */
export function ReadBlock({ value, calm }: { value: ReviewValue; calm: boolean }) {
  const { t } = useTranslation();
  const m = readModel(t, value);
  const word = m.state === null ? null : m.state === 'high' ? t('status.high') : m.state === 'low' ? t('status.low') : m.state === 'in_range' ? t('status.inRange') : m.state === 'unclear' ? t('status.unclear') : t('status.noRange');
  return (
    <div className="review-read" data-testid="review-read" role="group" aria-label={readLabel(t, m, word)}>
      <div aria-hidden="true">
        <p className="review-read-name" data-testid="review-read-name">{m.name}</p>
        <p className="review-read-line"><span className={calm ? 'review-read-value review-read-value--calm' : 'review-read-value'} data-testid="review-read-value">{m.value}</span><span className="review-read-unit" data-testid="review-read-unit">{m.unit}</span></p>
        <p className="review-read-chips" data-testid={m.state ? 'review-read-status' : undefined}>
          {m.state ? <RangeStatus state={m.state} testId="review-read-pill" size={calm ? 'calm' : 'standard'} /> : null}
          <span data-testid="review-read-unverified"><StatusChip kind="unverified" testId="review-read-unv" size={calm ? 'calm' : 'standard'} /></span>
        </p>
        {m.range ? <p className="review-read-range" data-testid="review-read-range">{m.range}</p> : null}
      </div>
    </div>
  );
}

/** "More": the menu with "Not a test result" and "Skip for now". Enter or Down opens; arrows move; Escape closes and returns focus. No single-key shortcuts. */
export function MoreMenu({ disabled, onNotResult, onSkip, buttonId = 'review-more' }: { disabled: boolean; onNotResult: () => void; onSkip?: () => void; buttonId?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const id = useId();
  useEffect(() => { if (open) items.current[0]?.focus(); }, [open]);
  const close = (back: boolean) => { setOpen(false); if (back) button.current?.focus(); };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items.current.filter((x): x is HTMLButtonElement => !!x);
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); } else if (e.key === 'Tab') close(false);
  };
  return (
    <div className="review-more">
      <button ref={button} type="button" className="btn btn-text review-more-button" data-testid={buttonId} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-disabled={disabled || undefined}
        onClick={() => { if (!disabled) setOpen((o) => !o); }} onKeyDown={(e) => { if (!disabled && e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}>{t('review.more')}</button>
      {open ? (
        <div id={id} role="menu" className="review-more-menu" data-testid="review-more-menu" onKeyDown={key}>
          <button ref={(el) => { items.current[0] = el; }} type="button" role="menuitem" className="btn btn-text" data-testid="review-not-result" onClick={() => { close(false); onNotResult(); }}>{t('review.notResult')}</button>
          {onSkip ? <button ref={(el) => { items.current[1] = el; }} type="button" role="menuitem" className="btn btn-text" data-testid="review-skip" onClick={() => { close(false); onSkip(); }}>{t('review.skip')}</button> : null}
        </div>
      ) : null}
    </div>
  );
}

export type CropState = { k: 'loading' } | { k: 'ready'; crop: Crop } | { k: 'failed' };
/** Makes the row's picture on the device for the value shown; the picture of the value before is gone before the next is made. */
export function useCrop(pictures: Pictures, value: ReviewValue | null, retry: number): CropState {
  const [state, setState] = useState<{ id: string; retry: number; s: CropState } | null>(null);
  const id = value?.id ?? null;
  useEffect(() => {
    if (!value || !value.documentId || value.pageNo === null) return;
    let live = true;
    void pictures.crop(value.documentId, value.pageNo, value.bbox).then(
      (crop) => { if (live) setState({ id: value.id, retry, s: { k: 'ready', crop } }); },
      () => { log('review_crop_failed'); if (live) setState({ id: value.id, retry, s: { k: 'failed' } }); },
    );
    return () => { live = false; };
  }, [pictures, id, retry]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!value) return { k: 'loading' };
  if (!value.documentId || value.pageNo === null || !value.bbox) return { k: 'failed' };
  return state && state.id === value.id && state.retry === retry ? state.s : { k: 'loading' };
}
export type PageState = { k: 'loading' } | { k: 'ready'; page: WholePage } | { k: 'failed' };
export function useWholePage(pictures: Pictures, value: ReviewValue | null, active: boolean, pageNo: number | null, retry = 0): PageState {
  const [state, setState] = useState<{ key: string; s: PageState } | null>(null);
  const key = value && pageNo !== null ? `${value.id}:${pageNo}:${retry}` : '';
  useEffect(() => {
    if (!active || !value || !value.documentId || pageNo === null) return;
    let live = true;
    void pictures.wholePage(value.documentId, pageNo, pageNo === value.pageNo ? value.bbox : null).then(
      (page) => { if (live) setState({ key, s: { k: 'ready', page } }); },
      () => { log('review_crop_failed'); if (live) setState({ key, s: { k: 'failed' } }); },
    );
    return () => { live = false; };
  }, [pictures, key, active]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!active || !value || pageNo === null) return { k: 'loading' };
  return state && state.key === key ? state.s : { k: 'loading' };
}

const STEPS = REVIEW_CONFIG.zoomSteps;
/** True once this picture (or its failure) has been shown and painted; false again while another is made. */
export function useSettled(kind: CropState['k'], src: string, shown: boolean): boolean {
  const key = kind === 'loading' ? '' : kind === 'failed' ? 'failed' : src;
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
/** The picture with "Bigger" and "Smaller" (the same steps as DF-4: 100, 150, 200, 300 percent). The picture scrolls inside its own region when it is bigger. */
export function CropPicture({ state, alt, onRetry, extra, room, hiddenId, plain = false, onHidden, onSettled, onPlace }: { state: CropState; alt: string; onRetry: () => void; /** A third button; off until there is a picture. */ extra?: (off: boolean) => ReactNode; /** Everything has its room from the start, so that nothing under the picture moves when it comes, when its row is partly hidden, or when it fails (STORY-114: a button stands there). The box of the row says how high the picture will be. */ room?: { bbox: readonly number[] | null }; /** The id of the line "Part of the row is hidden" where the screen draws it itself: the picture is described by it, wherever it stands. */ hiddenId?: string; /** Says whether the picture, its buttons and the hidden-row line stand in their place. */ onSettled?: (settled: boolean) => void; /** Changes whenever one of them may have moved. */ onPlace?: (place: string) => void; /** Calm: the strip is the row itself, so no frame is drawn on it. */ plain?: boolean; /** The screen says "Part of the row is hidden" itself, under what was read (design section 147); without it the line stands under the buttons. */ onHidden?: (hidden: boolean) => void }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [ref, w] = useWidth<HTMLDivElement>();
  // opens at the first step at which the row is readable (openingStep); where it stands sideways follows the step (rowScrollLeft)
  const src = state.k === 'ready' ? state.crop.src : '';
  const row = state.k === 'ready' ? state.crop.row : null;
  const open = state.k === 'ready' ? openingStep(w * (state.crop.height / state.crop.width) * state.crop.row.h, STEPS) : 0;
  useEffect(() => { setStep(open); }, [src, open]); // eslint-disable-line react-hooks/set-state-in-effect
  const scroller = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const look = () => { const box = scroller.current; if (box && row) setHidden(rowHidden(row, box.clientWidth, box.scrollWidth, box.scrollLeft)); };
  const place = () => {
    const box = scroller.current;
    if (box && row) box.scrollLeft = rowScrollLeft(row, box.clientWidth, box.scrollWidth, STEPS[step] ?? 1);
    look();
  };
  useEffect(place, [src, step, w, row?.x, row?.w]); // eslint-disable-line react-hooks/exhaustive-deps
  const partHidden = state.k === 'ready' && hidden;
  useEffect(() => { onHidden?.(partHidden); }, [partHidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loaded, setLoaded] = useState('');
  const settled = useSettled(state.k, src, loaded === src && w > 0);
  if (state.k === 'loading' && loaded !== '') setLoaded('');
  useEffect(() => { onSettled?.(settled); }, [settled]); // eslint-disable-line react-hooks/exhaustive-deps
  // the line keeps its space once it has been there, so only its first coming moves anything
  const [wasHidden, setWasHidden] = useState(false);
  if (partHidden && !wasHidden) setWasHidden(true);
  const stands = [state.k, settled, loaded === src, w, step, wasHidden].join(' ');
  useEffect(() => { onPlace?.(stands); }, [stands]); // eslint-disable-line react-hooks/exhaustive-deps
  const off = state.k !== 'ready';
  // the whole stays as high as it was, at this width: the words of a failed picture take the room of its buttons, and a picture lower than "Loading..." leaves the rest of it free
  const [high, setHigh] = useState({ w: 0, px: 0 });
  const keeps = room !== undefined;
  useEffect(() => {
    const px = keeps ? ref.current?.offsetHeight ?? 0 : 0;
    if (px > 0) setHigh((was) => (was.w === w && was.px >= px ? was : { w, px }));
  }, [keeps, ref, w, state.k, step, settled]);
  const waits = room && state.k === 'loading' ? { minHeight: `min(24rem, ${pictureRoom(cropView(room.bbox), w, STEPS)}px)` } : undefined;
  return (
    <div className={room ? 'review-crop-block review-crop-block--room' : 'review-crop-block'} style={keeps && high.w === w ? { minHeight: high.px } : undefined} ref={ref}>
      <div className="review-crop" data-testid="review-crop" role="group" aria-label={t('review.crop.label')}>
        {state.k === 'loading' ? <p role="status" className="review-crop-loading" style={waits} data-testid="review-crop-loading">{t('review.crop.loading')}</p> : null}
        {state.k === 'ready' ? (
          <div ref={scroller} onScroll={look} onLoadCapture={() => { place(); setLoaded(src); }} onErrorCapture={() => setLoaded(src)} className="review-crop-scroll" tabIndex={0} role="region" aria-describedby={partHidden ? hiddenId : undefined} aria-label={t('review.crop.label')}><PageImage eager src={state.crop.src} alt={alt} highlight={plain ? null : padHighlight(state.crop.row)} width={`${(STEPS[step] ?? 1) * 100}%`} /></div>
        ) : null}
        {state.k === 'failed' ? (
          <div className="review-crop-failed">
            <p role="status" data-testid="review-crop-failed">{t('review.crop.failed')}</p>
            <p data-testid="review-crop-paper">{t('review.crop.paper')}</p>
            <button type="button" className="btn btn-outlined review-small" data-testid="review-crop-retry" onClick={onRetry}>{t('common.tryAgain')}</button>
          </div>
        ) : null}
      </div>
      {/* there from the start, off until there is a picture, so that nothing below moves when it arrives; none when there will be no picture */}
      {state.k !== 'failed' ? (
        <div className="review-zoom">
          <SignButton sign="bigger" name={t('review.crop.bigger')} calm={plain === true} className="btn btn-outlined review-small" testId="review-crop-bigger" off={off || step >= STEPS.length - 1} onPress={() => { if (!off) setStep((s) => Math.min(STEPS.length - 1, s + 1)); }} />
          <SignButton sign="smaller" name={t('review.crop.smaller')} calm={plain === true} className="btn btn-outlined review-small" testId="review-crop-smaller" off={off || step <= 0} onPress={() => { if (!off) setStep((s) => Math.max(0, s - 1)); }} />
          {extra?.(off)}
        </div>
      ) : null}
      {/* under all the buttons (design 140): it comes and goes without moving them */}
      {!onHidden && (partHidden || (room && !plain && state.k !== 'failed')) ? <p className={partHidden ? 'review-row-hidden' : 'review-row-hidden review-row-hidden--kept'} data-testid="review-crop-hidden">{t('review.crop.hidden')}</p> : null}
    </div>
  );
}
