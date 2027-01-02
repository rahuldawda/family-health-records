import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { PageHead } from '../look/PageTop.tsx';
import { ValueLines } from './ValueLines.tsx';
import type { UploadResult } from './UploadReview.tsx';

/** UP-9 Saved (addendum A-5): the h1 takes focus; the removed-pages line again, because those pages are gone for good; the neutral "Not optimised" chip when the file could not be made smaller. */
export function UploadSaved({ result, personName, look, onDone, onCheck }: { result: UploadResult; /** Whose reports it was saved to: how a person notices a report saved for the wrong person. */ personName?: string; look?: 'standard' | 'calm'; onDone: () => void; /** Given only to a person who may check values. */ onCheck?: () => void }) {
  const { t } = useTranslation();
  const calm = look === 'calm';
  const toCheck = result.values?.toCheck ?? 0;
  const check = calm ? 'btn btn-outlined upload-save upload-save--calm' : 'btn btn-outlined upload-save';
  return (
    <main className="page upload-page">
      {/* a heading that names a person: the tab title stays generic (STORY-096) */}
      <PageHead><PageTitle testId="upload-saved" docTitle={t('upload.saved')}>{personName ? t('upload.savedTo', { name: personName }) : t('upload.saved')}</PageTitle></PageHead>
      <ValueLines result={result} />
      {result.removedPages > 0 ? <p className="upload-line" data-testid="upload-removed-pages">{t('upload.blankRemoved', { count: result.removedPages })}</p> : null}
      {result.kind === 'not_optimised' ? <p className="upload-line"><span className="chip"><span aria-hidden="true">{t('common.iconInfo')}</span> <span data-testid="upload-chip-not-optimised">{t('upload.notOptimisedChip')}</span></span></p> : null}
      {toCheck > 0 ? (onCheck
        ? <button type="button" className={check} data-testid="upload-check-values" onClick={onCheck}>{t('review.card.check', { count: toCheck })}</button>
        // who may check is read after this screen opens: the button's room is kept from the start, so "Done" does not move under a press
        : <button type="button" className={`${check} upload-space`} aria-hidden="true" disabled>{t('review.card.check', { count: toCheck })}</button>) : null}
      <button type="button" className={calm ? 'btn btn-primary upload-save upload-save--calm' : 'btn btn-primary upload-save'} data-testid="upload-done" onClick={onDone}>{t('upload.done')}</button>
    </main>
  );
}
