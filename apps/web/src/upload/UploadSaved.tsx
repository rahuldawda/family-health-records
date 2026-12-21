import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import type { UploadResult } from './UploadReview.tsx';

/** UP-9 Saved (addendum A-5): the h1 takes focus; the removed-pages line again, because those pages are gone for good; the neutral "Not optimised" chip when the file could not be made smaller. */
export function UploadSaved({ result, look, onDone }: { result: UploadResult; look?: 'standard' | 'calm'; onDone: () => void }) {
  const { t } = useTranslation();
  const calm = look === 'calm';
  return (
    <main className="page upload-page">
      <PageTitle testId="upload-saved">{t('upload.saved')}</PageTitle>
      {result.kind === 'photo' || result.hasText === false ? <p className="upload-line" data-testid="upload-values-not-read">{t('upload.savedNotRead')}</p> : null}
      {result.removedPages > 0 ? <p className="upload-line" data-testid="upload-removed-pages">{t('upload.removedPages', { count: result.removedPages })}</p> : null}
      {result.kind === 'not_optimised' ? <p className="upload-line"><span className="chip"><span aria-hidden="true">{t('common.iconInfo')}</span> <span data-testid="upload-chip-not-optimised">{t('upload.notOptimisedChip')}</span></span></p> : null}
      <button type="button" className={calm ? 'btn btn-primary upload-save upload-save--calm' : 'btn btn-primary upload-save'} data-testid="upload-done" onClick={onDone}>{t('upload.done')}</button>
    </main>
  );
}
