import { useTranslation } from 'react-i18next';
import { SectionHeading } from './look/SectionHeading.tsx';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { PrivacyContact } from './PrivacyContact.tsx';
import { onLinkClick } from './router.ts';
import { RowChevron } from './RowChevron.tsx';

export interface ConsentSettingsProps {
  agreedAt: string;
  /** The version agreed to. The policy page names its version; this page does not (STORY-122, F40). */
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
export function ConsentSettings({ agreedAt, role, onDownloadMine, onExportFamily, onDeleteAccount, onBack }: ConsentSettingsProps) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead onBack={onBack} backTestId="settings-back"><PageTitle>{t('privacy.title')}</PageTitle></PageHead>
      <p data-testid="consent-agreed">{t('privacy.agreed', { date: formatDate(agreedAt) })}</p>
      <ul className="rows">
        <li><a className="row row-info" href="/privacy" data-testid="consent-open-policy" onClick={onLinkClick('/privacy')}>{t('privacy.read')}<RowChevron /></a></li>
        {onDownloadMine ? <li><button type="button" className="row row-button row-download" data-testid="export-mine" onClick={onDownloadMine}>{t('privacy.exportMine')}<RowChevron /></button></li> : null}
        {onExportFamily && role === 'owner' ? <li><button type="button" className="row row-button row-download" data-testid="export-family" onClick={onExportFamily}>{t('privacy.exportFamily')}<RowChevron /></button></li> : null}
        <li>
          <a className="row row-delete" href="/delete-account" data-testid="consent-delete-account" onClick={(e) => { e.preventDefault(); onDeleteAccount(); }}>{t('privacy.delete')}<RowChevron /></a>
        </li>
      </ul>
      <SectionHeading>{t('privacy.complain')}</SectionHeading>
      <p>{t('privacy.complainBody')}</p>
      <PrivacyContact />
      <p className="note">{t('privacy.correct')}</p>
    </main>
  );
}
