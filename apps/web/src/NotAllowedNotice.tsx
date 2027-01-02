import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';

/** A member or viewer who reaches FS-3, FS-4 or FS-6 by a stale link (A3): the words and Back. */
export function NotAllowedNotice({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead><PageTitle testId="not-allowed">{t('family.notAllowed')}</PageTitle></PageHead>
      <button type="button" className="btn btn-outlined btn-back" data-testid="not-allowed-back" onClick={onBack}>{t('common.back')}</button>
    </main>
  );
}
