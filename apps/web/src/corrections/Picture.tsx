import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REVIEW_CONFIG, padHighlight, type CorrectionValue } from '@fhr/core';
import { PageImage } from '../pages/PageImage.tsx';
import { SignButton } from '../SignButton.tsx';
import { HIDDEN_ID } from '../review/HiddenLine.tsx';
import { CropPicture, useCrop, useWholePage } from '../review/parts.tsx';
import type { Pictures } from '../review/pictures.ts';

const STEPS = REVIEW_CONFIG.zoomSteps;

/** The row on the stored page, with "Bigger", "Smaller" and the whole page. The whole page takes the sheet's content until "Back"; the report page's page view (S5-B10) may replace it. */
export function Picture({ pictures, value, calm, whole, onWhole, takeReturn, onHidden }: { pictures: Pictures; value: CorrectionValue; calm: boolean; whole: boolean; onWhole: (open: boolean) => void; /** True once, after "Back" from the whole page. */ takeReturn: () => boolean; onHidden?: (hidden: boolean) => void }) {
  const { t } = useTranslation();
  const [retry, setRetry] = useState(0);
  const crop = useCrop(pictures, value, retry);
  const page = useWholePage(pictures, value, whole, value.pageNo, retry);
  const [step, setStep] = useState(0);
  useEffect(() => { if (whole) document.querySelector<HTMLElement>('[data-testid="value-page-back"]')?.focus(); }, [whole]);
  // the picture is drawn again after "Back": focus goes to what was pressed once it is there
  useEffect(() => { if (!whole && crop.k !== 'loading' && takeReturn()) document.querySelector<HTMLElement>('[data-testid="value-open-page"], [data-testid="review-crop-retry"]')?.focus(); }, [whole, crop.k, takeReturn]);
  const alt = t('review.crop.alt', { text: value.rawText });
  if (value.noReport) return <p className="note" data-testid="value-no-picture">{t('changes.noPicture')}</p>;
  if (whole) {
    return (
      <div data-testid="value-page">
        <button type="button" className="btn btn-text btn-back" data-testid="value-page-back" onClick={() => onWhole(false)}>{t('common.back')}</button>
        {page.k === 'loading' ? <p role="status">{t('review.crop.loading')}</p> : null}
        {page.k === 'failed' ? (
          <div>
            <p role="status">{t('review.crop.failed')}</p>
            <button type="button" className="btn btn-outlined" onClick={() => setRetry((n) => n + 1)}>{t('common.tryAgain')}</button>
          </div>
        ) : null}
        {page.k === 'ready' ? (
          <>
            <div className="value-page" tabIndex={0} role="region" aria-label={t('review.page.region', { n: value.pageNo ?? 1, total: page.page.pageCount })}>
              <PageImage eager src={page.page.src} alt={value.docDate ? t('review.page.alt', { n: value.pageNo ?? 1, date: value.docDate }) : t('review.page.altUndated', { n: value.pageNo ?? 1 })} highlight={page.page.row ? padHighlight(page.page.row, 0.3, 0.005) : null} width={`${(STEPS[step] ?? 1) * 100}%`} />
            </div>
            <div className="review-zoom">
              <SignButton sign="bigger" name={t('review.crop.bigger')} calm={calm} className="btn btn-outlined review-small" testId="value-page-bigger" off={step >= STEPS.length - 1} onPress={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))} />
              <SignButton sign="smaller" name={t('review.crop.smaller')} calm={calm} className="btn btn-outlined review-small" testId="value-page-smaller" off={step <= 0} onPress={() => setStep((s) => Math.max(0, s - 1))} />
            </div>
          </>
        ) : null}
      </div>
    );
  }
  return (
    <div data-testid="value-crop">
      <CropPicture state={crop} alt={alt} plain={calm} onHidden={onHidden} hiddenId={onHidden ? HIDDEN_ID : undefined} onRetry={() => setRetry((n) => n + 1)}
        room={{ bbox: value.bbox }} extra={(off) => <button type="button" className="btn btn-outlined review-small" data-testid="value-open-page" aria-disabled={off || undefined} onClick={() => { if (!off) onWhole(true); }}>{t('changes.wholePage')}</button>} />
    </div>
  );
}
