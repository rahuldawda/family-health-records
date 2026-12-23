import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { sizePair, type SizeText } from './sizes.ts';

export interface UploadResult { kind: 'made_smaller' | 'not_optimised' | 'photo'; beforeBytes: number; afterBytes: number; keptPages: number; removedPages: number; /** False when no text was read (a photo, a scanned PDF). Missing is read as true. */ hasText?: boolean }
export interface UploadReviewProps { person: string; result: UploadResult; online: boolean; saving: boolean; failed: boolean; /** The save got no answer: it may be saved. */ unsure?: boolean; look?: 'standard' | 'calm'; onSave: () => void; onCancel: () => void }

export function useSize() {
  const { t } = useTranslation();
  return (s: SizeText) => (s.unit === 'mb' ? t('upload.sizeMb', { n: s.n }) : t('upload.sizeKb', { n: s.n }));
}

/** UP-7 Check before saving (STORY-006 AC5, AC10, STORY-007 AC7): who it is for, how big the file was and is, the pages removed and kept, and Save. Save is `aria-disabled`, never `disabled`, so it stays reachable and says why. */
export function UploadReview(p: UploadReviewProps) {
  const { t } = useTranslation();
  const size = useSize();
  const calm = p.look === 'calm';
  const off = !p.online || p.saving;
  const [before, after] = sizePair(p.result.beforeBytes, p.result.afterBytes);
  return (
    <main className="page upload-page">
      <PageTitle testId="upload-review-title">{t('upload.readyTitle')}</PageTitle>
      <p data-testid="upload-person-line">{t('upload.personLine', { name: p.person })}</p>
      {p.result.kind === 'made_smaller' ? <p className="upload-line" data-testid="upload-made-smaller">{t('upload.madeSmaller', { before: size(before), after: size(after) })}</p> : null}
      {p.result.kind === 'not_optimised' ? <p className="upload-line"><span aria-hidden="true">{t('common.iconInfo')}</span> <span data-testid="upload-not-optimised">{t('upload.notOptimised')}</span></p> : null}
      {p.result.kind === 'photo' ? <><p className="upload-line" data-testid="upload-photos-as-is">{t('upload.photosAsIs')}</p><p className="note" data-testid="upload-no-ocr">{t('upload.noOcrYet')}</p></> : null}
      {p.result.removedPages > 0 ? <p className="upload-line" data-testid="upload-removed-pages">{t('upload.removedPages', { count: p.result.removedPages })}</p> : null}
      {p.result.kind !== 'photo' ? <p className="upload-line" data-testid="upload-kept-pages">{t('upload.readyPages', { count: p.result.keptPages })}</p> : null}
      {p.failed ? <p className="banner banner-error" role="alert" data-testid="upload-save-failed">{t('upload.saveFailed')}</p> : null}
      {p.unsure ? <p id="upload-save-unsure" className="banner" role="status" data-testid="upload-save-unsure">{t('upload.saveUnsure')}</p> : null}
      {/* not with the sentence above: choosing the file again could then make a second copy */}
      {!p.online && !p.unsure ? <p id="upload-offline-reason" className="note" data-testid="upload-offline-reason">{t('upload.offlineSave')}</p> : null}
      <button type="button" className={calm ? 'btn btn-primary upload-save upload-save--calm' : 'btn btn-primary upload-save'} data-testid="upload-save" aria-disabled={off ? true : undefined} aria-busy={p.saving ? true : undefined} aria-describedby={p.unsure ? 'upload-save-unsure' : !p.online ? 'upload-offline-reason' : undefined} onClick={() => { if (!off) p.onSave(); }}>
        {p.saving ? t('upload.saving') : t('upload.saveReport')}
      </button>
      <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-cancel" onClick={p.onCancel}>{t('upload.cancel')}</button>
    </main>
  );
}
