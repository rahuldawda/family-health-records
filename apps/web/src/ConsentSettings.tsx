import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { PrivacyContact } from './PrivacyContact.tsx';
import { onLinkClick } from './router.ts';
import { RowChevron } from './RowChevron.tsx';
import { withVersion } from './version.tsx';

export interface ConsentSettingsProps {
  agreedAt: string;
  policyVersion: string;
  /** From the server, never from the screen: only 'owner' sees the family export. Anything else, or nothing, fails closed. */
  role?: 'owner' | 'caregiver' | 'member' | 'viewer';
  /** CN-6: the row shows only when a handler is passed. */
  onDownloadMine?: () => void;
  /** SC-6: shown only to the owner, and only with a handler. */
  onExportFamily?: () => void;
  onDeleteAccount: () => void;
  onBack?: () => void;
}

/** CN-5 Your privacy: the date agreed, the policy version, the policy, deletion, how to complain. */
export function ConsentSettings({ agreedAt, policyVersion, role, onDownloadMine, onExportFamily, onDeleteAccount, onBack }: ConsentSettingsProps) {
  const { t } = useTranslation();
  return (
    <main className="page">
      {onBack ? <button type="button" className="btn btn-text btn-back" data-testid="settings-back" onClick={onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('privacy.title')}</PageTitle>
      <p data-testid="consent-agreed">{withVersion(t('privacy.agreed', { date: formatDate(agreedAt), version: policyVersion }), policyVersion)}</p>
      <ul className="rows">
        <li><a className="row row-info" href="/privacy" data-testid="consent-open-policy" onClick={onLinkClick('/privacy')}>{t('privacy.read')}<RowChevron /></a></li>
        {onDownloadMine ? <li><button type="button" className="row row-button row-download" data-testid="export-mine" onClick={onDownloadMine}>{t('privacy.exportMine')}<RowChevron /></button></li> : null}
        {onExportFamily && role === 'owner' ? <li><button type="button" className="row row-button row-download" data-testid="export-family" onClick={onExportFamily}>{t('privacy.exportFamily')}<RowChevron /></button></li> : null}
        <li>
          <a className="row row-delete" href="/delete-account" data-testid="consent-delete-account" onClick={(e) => { e.preventDefault(); onDeleteAccount(); }}>{t('privacy.delete')}<RowChevron /></a>
        </li>
      </ul>
      <h2 className="block-title">{t('privacy.complain')}</h2>
      <p>{t('privacy.complainBody')}</p>
      <PrivacyContact />
      <p className="note">{t('privacy.correct')}</p>
    </main>
  );
}
