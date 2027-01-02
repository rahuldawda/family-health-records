import { InfoSign } from '../look/InfoSign.tsx';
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
  const check = calm ? 'btn btn-outlined upload-save upload-save--calm' : 'btn btn-primary upload-save';
  // in the Standard look the thing to do is the filled one: the check where there is one, else "Done"
  const done = calm ? 'btn btn-primary upload-save upload-save--calm' : toCheck > 0 && onCheck ? 'btn btn-text upload-save' : 'btn btn-primary upload-save';
  return (
    <main className="page upload-page">
      {/* a heading that names a person: the tab title stays generic (STORY-096) */}
      <PageHead><PageTitle testId="upload-saved" docTitle={t('upload.saved')}>{personName ? t('upload.savedTo', { name: personName }) : t('upload.saved')}</PageTitle></PageHead>
      <ValueLines result={result} short={!calm} />
      {result.removedPages > 0 ? <p className="upload-line" data-testid="upload-removed-pages">{t('upload.blankRemoved', { count: result.removedPages })}</p> : null}
      {result.kind === 'not_optimised' ? <p className="upload-line"><span className="chip"><InfoSign /><span data-testid="upload-chip-not-optimised">{t('upload.notOptimisedChip')}</span></span></p> : null}
      {toCheck > 0 ? (onCheck
        ? <button type="button" className={check} data-testid="upload-check-values" onClick={onCheck}>{calm ? t('review.card.check', { count: toCheck }) : t('review.card.checkCount', { count: toCheck })}</button>
        // in the Standard look the words that stay for a person who may not check, in the button's room
        : !calm ? <p className="btn upload-save upload-to-check" data-testid="upload-to-check">{t('review.card.count', { count: toCheck })}</p>
        // who may check is read after this screen opens: the button's room is kept from the start, so "Done" does not move under a press
        : <button type="button" className={`${check} upload-space`} aria-hidden="true" disabled>{t('review.card.check', { count: toCheck })}</button>) : null}
      <button type="button" className={done} data-testid="upload-done" onClick={onDone}>{t('upload.done')}</button>
    </main>
  );
}
