import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { onLinkClick } from './router.ts';

export interface ConsentSettingsProps {
  agreedAt: string;
  policyVersion: string;
  onDeleteAccount: () => void;
  onBack?: () => void;
}

/** CN-5 Your privacy: the date agreed, the policy version, the policy, deletion, how to complain. */
export function ConsentSettings({ agreedAt, policyVersion, onDeleteAccount, onBack }: ConsentSettingsProps) {
  const { t } = useTranslation();
  return (
    <main className="page">
      {onBack ? <button type="button" className="btn btn-text btn-back" data-testid="settings-back" onClick={onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('privacy.title')}</PageTitle>
      <p data-testid="consent-agreed">{t('privacy.agreed', { date: formatDate(agreedAt), version: policyVersion })}</p>
      <ul className="rows">
        <li><a className="row row-info" href="/privacy" data-testid="consent-open-policy" onClick={onLinkClick('/privacy')}>{t('privacy.read')}</a></li>
        <li>
          <a className="row row-delete" href="/delete-account" data-testid="consent-delete-account" onClick={(e) => { e.preventDefault(); onDeleteAccount(); }}>{t('privacy.delete')}</a>
        </li>
      </ul>
      <h2 className="block-title">{t('privacy.complain')}</h2>
      <p>{t('privacy.complainBody')}</p>
      <p className="note">{t('privacy.correct')}</p>
    </main>
  );
}
