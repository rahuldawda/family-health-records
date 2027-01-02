import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { PageHead } from '../look/PageTop.tsx';

/** A typed or old address of the upload flow for a person who may not add reports (a viewer): the words and Back, no picker (STORY-001 AC8). */
export function UploadNotAllowed({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead><PageTitle testId="upload-not-allowed-title">{t('upload.open')}</PageTitle></PageHead>
      <p data-testid="not-allowed">{t('upload.notAllowed')}</p>
      <button type="button" className="btn btn-outlined upload-choose-another" data-testid="not-allowed-back" onClick={onBack}>{t('common.back')}</button>
    </main>
  );
}
