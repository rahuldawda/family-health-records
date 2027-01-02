import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { REVIEW_CONFIG, dayMonthYear, openingStep, padHighlight, rowHidden, type ReviewState, type ReviewStore, type ReviewValue } from '@fhr/core';
import { PageImage } from '../pages/PageImage.tsx';
import { PageTitle } from '../Heading.tsx';
import { SignButton } from '../SignButton.tsx';
import { CropPicture, useCrop, useSettled, useStill, useWholePage } from './parts.tsx';
import type { Pictures } from './pictures.ts';
import { progressLine, reportTitle } from './words.ts';

const STEPS = REVIEW_CONFIG.zoomSteps;

/** What both VR-2 and VR-4 show around their own controls: back, title, progress, report line, the picture (a crop, or at 1280 the whole page with the row framed) and the footer. */
export function ValueFrame(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null;
  titleKey: 'check' | 'unreadable'; /** The tab's title too: one fixed line. */ title: string; /** The heading, when it says more than the title. */ heading?: string; backId: string; titleId: string; wide: boolean; calm: boolean; footer: ReactNode;
  /** The chip and the controls, in order. `buttonsAnchor` is where the skip link lands. */
  children: ReactNode; ai?: ReactNode; onBack: () => void;
  /** Tells the parent whether the picture is still loading (the answer buttons then say "Loading"). */
  onPicture?: (k: 'loading' | 'ready' | 'failed') => void;
  /** Tells the parent whether the value and everything about its picture have stood still long enough for an answer (design section 157). */
  onStill?: (still: boolean) => void;
  /** Given: the screen shows "Part of the row is hidden" itself (not in the wide layout, where the line stays under the page buttons). */
  onHidden?: (hidden: boolean) => void;
}) {
  const { t } = useTranslation();
  const [retry, setRetry] = useState(0);
  const crop = useCrop(p.pictures, p.wide ? null : p.value, retry);
  const [pageNo, setPageNo] = useState<number | null>(p.value.pageNo);
  useEffect(() => { setPageNo(p.value.pageNo); }, [p.value.id, p.value.pageNo]); // eslint-disable-line react-hooks/set-state-in-effect
  const whole = useWholePage(p.pictures, p.value, p.wide, pageNo, retry);
  const [step, setStep] = useState(0);
  // the crop counts as loading until it, its buttons and the hidden-row line stand in place (design section 155): the answers wait for that
  const [settled, setSettled] = useState(false);
  const [cropPlace, setCropPlace] = useState('');
  // the whole page (1280) is shown once its image has loaded; the answers wait for it as for the crop
  const pageSrc = whole.k === 'ready' ? whole.page.src : '';
  const [pageLoaded, setPageLoaded] = useState('');
  const pageSettled = useSettled(whole.k, pageSrc, pageLoaded === pageSrc);
  const kind = p.wide ? (pageSettled ? whole.k : 'loading') : settled ? crop.k : 'loading';
  useEffect(() => { p.onPicture?.(kind); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // focus moves to the progress line after an answer, Undo or a new value (the title has it on arrival)
  const progress = useRef<HTMLParagraphElement>(null);
  const seen = useRef(p.state.focusSeq);
  useEffect(() => { if (p.state.focusSeq !== seen.current) { seen.current = p.state.focusSeq; progress.current?.focus({ preventScroll: true }); } }, [p.state.focusSeq]);
  // The row is brought to the middle of the picture's own box on the wide page, instantly with reduced motion. Only that box scrolls:
  // the window stays at the top of the screen (scrollIntoView would move it too). Run again when the picture has its size.
  const pageBox = useRef<HTMLElement>(null);
  const showRow = () => {
    const box = pageBox.current;
    const row = box?.querySelector<HTMLElement>('[data-testid="page-highlight"]');
    if (!box || !row) return;
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollTo?.({ top: box.scrollTop + r.top - b.top - (box.clientHeight - r.height) / 2, left: box.scrollLeft + r.left - b.left - (box.clientWidth - r.width) / 2, behavior: still ? 'auto' : 'smooth' });
  };
  // part of the row outside the pane's box: said in a line under it
  const [hidden, setHidden] = useState(false);
  const [wasHidden, setWasHidden] = useState(false);
  if (p.wide && hidden && !wasHidden) setWasHidden(true);
  // the value came on screen when this mounted; after that, every move of the picture, its buttons or the hidden-row line starts the wait again (design section 157)
  const still = useStill(p.wide ? ['page', whole.k, pageSettled, pageLoaded === pageSrc, wasHidden].join(' ') : cropPlace);
  useEffect(() => { p.onStill?.(still); }, [still]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = () => {
    const box = pageBox.current;
    const img = box?.querySelector('img');
    const row = whole.k === 'ready' && pageNo === p.value.pageNo ? whole.page.row : null;
    setHidden(!!(box && img && row && rowHidden(row, box.clientWidth, img.getBoundingClientRect().width, box.scrollLeft)));
  };
  // each value opens at the first step at which its row is readable, once the page has its size
  const opened = useRef<string | null>(null);
  const openRow = () => {
    const box = pageBox.current;
    const img = box?.querySelector('img');
    if (!box || !img?.naturalWidth || whole.k !== 'ready' || !whole.page.row || pageNo !== p.value.pageNo || opened.current === p.value.id) return;
    opened.current = p.value.id;
    setStep(openingStep(box.clientWidth * (img.naturalHeight / img.naturalWidth) * whole.page.row.h, STEPS));
  };
  useEffect(() => { if (whole.k === 'ready') { openRow(); showRow(); look(); } }, [whole.k, pageNo, p.value.id, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const alt = t('review.crop.alt', { text: p.value.rawText });
  const name = p.personName ?? '';
  // after an answer or Undo the next value is a new screen: focus goes to its progress line
  useEffect(() => { if (p.state.focus === 'progress') progress.current?.focus({ preventScroll: true }); }, [p.value.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const prog = p.state.progress;
  const progressNode = <p className="review-progress-line" data-testid="review-check-progress" tabIndex={-1} ref={progress}>{prog ? progressLine(t, prog) : ''}</p>;
  const report = <p className="note" data-testid="review-check-report">{p.personName ? t('review.check.report', { report: reportTitle(t, p.docDate), name }) : reportTitle(t, p.docDate)}</p>;
  const titleNode = <PageTitle testId={p.titleId} docTitle={p.title}>{p.heading ?? p.title}</PageTitle>;
  const back = <button type="button" className="btn btn-text btn-back" data-testid={p.backId} onClick={p.onBack}>{t('common.back')}</button>;

  if (p.wide) {
    const total = whole.k === 'ready' ? whole.page.pageCount : null;
    const pageAlt = p.docDate ? t('review.page.alt', { n: pageNo ?? 1, date: dayMonthYear(p.docDate) }) : t('review.page.altUndated', { n: pageNo ?? 1 });
    return (
      <div className="page review review-check review-check--wide">
        <a href="#review-yes" className="skip" data-testid="review-skip-to-buttons" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('[data-testid="review-yes"],[data-testid="unreadable-test"]')?.focus(); }}>{t('review.skipToButtons')}</a>
        {back}
        {titleNode}
        <div className="review-wide">
          <section ref={pageBox} onLoadCapture={() => { openRow(); showRow(); look(); setPageLoaded(pageSrc); }} onErrorCapture={() => setPageLoaded(pageSrc)} onScroll={look} className="review-page" data-testid="review-crop" role="region" aria-label={total ? t('review.page.region', { n: pageNo ?? 1, total }) : t('review.crop.label')} tabIndex={0}>
            {whole.k === 'loading' ? <p role="status" data-testid="review-crop-loading">{t('review.crop.loading')}</p> : null}
            {whole.k === 'ready' ? <PageImage eager src={whole.page.src} alt={pageAlt} highlight={pageNo === p.value.pageNo && whole.page.row ? padHighlight(whole.page.row, 0.3, 0.005) : null} width={`${(STEPS[step] ?? 1) * 100}%`} /> : null}
            {whole.k === 'failed' ? <div><p role="status" data-testid="review-crop-failed">{t('review.crop.failed')}</p><p data-testid="review-crop-paper">{t('review.crop.paper')}</p><button type="button" className="btn btn-outlined review-small" data-testid="review-crop-retry" onClick={() => setRetry((n) => n + 1)}>{t('common.tryAgain')}</button></div> : null}
          </section>
          <div className="review-page-buttons">
            <SignButton sign="bigger" name={t('review.crop.bigger')} calm={p.calm} className="btn btn-outlined review-small" testId="review-crop-bigger" off={step >= STEPS.length - 1} onPress={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))} />
            <SignButton sign="smaller" name={t('review.crop.smaller')} calm={p.calm} className="btn btn-outlined review-small" testId="review-crop-smaller" off={step <= 0} onPress={() => setStep((s) => Math.max(0, s - 1))} />
            <SignButton sign="back" name={t('review.page.prev')} calm={p.calm} className="btn btn-outlined review-small" testId="review-page-prev" off={(pageNo ?? 1) <= 1} onPress={() => setPageNo((n) => Math.max(1, (n ?? 1) - 1))} />
            {total ? <span data-testid="review-page-of">{t('reports.page.title', { n: pageNo ?? 1, total })}</span> : null}
            <SignButton sign="on" name={t('review.page.next')} calm={p.calm} className="btn btn-outlined review-small" testId="review-page-next" off={total === null || (pageNo ?? 1) >= total} onPress={() => setPageNo((n) => (n ?? 1) + 1)} />
            {hidden ? <p className="review-row-hidden" data-testid="review-crop-hidden">{t('review.crop.hidden')}</p> : null}
          </div>
          <div className="review-pane">
            {progressNode}
            {report}
            {p.ai}
            {p.children}
            {p.footer}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="page review review-check">
      {back}
      {titleNode}
      {progressNode}
      {report}
      <CropPicture state={crop} alt={alt} plain={p.calm} onHidden={p.onHidden} onSettled={setSettled} onPlace={setCropPlace} onRetry={() => setRetry((n) => n + 1)} />
      {p.ai}
      {p.children}
      {p.footer}
    </div>
  );
}
