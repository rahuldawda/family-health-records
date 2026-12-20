import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';

/** A stale address to an owner screen (STORY-062): the words and Back. */
export function OwnerOnlyNotice({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageTitle testId="owner-only">{t('family.ownerOnly')}</PageTitle>
      <button type="button" className="btn btn-outlined btn-back" data-testid="owner-only-back" onClick={onBack}>{t('common.back')}</button>
    </main>
  );
}
