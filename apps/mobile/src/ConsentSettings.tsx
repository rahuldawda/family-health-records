import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { PrivacyContact } from './PrivacyContact.tsx';
import { BackButton, Body, Button, Heading, Screen, Title } from './kit.tsx';

export interface ConsentSettingsProps {
  agreedAt: string;
  /** The version agreed to. The policy page names its version; this page does not (STORY-122, F40). */
  policyVersion: string;
  onOpenPolicy: () => void;
  /** From the server, never from the screen: only 'owner' sees the family export. Anything else, or nothing, fails closed. */
  role?: 'owner' | 'caregiver' | 'member' | 'viewer';
  onDownloadMine?: () => void;
  onExportFamily?: () => void;
  onDeleteAccount: () => void;
  onBack?: () => void;
}

/** CN-5 Your privacy. */
export function ConsentSettings({ agreedAt, role, onDownloadMine, onExportFamily, onOpenPolicy, onDeleteAccount, onBack }: ConsentSettingsProps) {
  const { t } = useTranslation();
  return (
    <Screen header={onBack ? <BackButton testID="settings-back" onPress={onBack} /> : undefined}>
      <Title>{t('privacy.title')}</Title>
      <Body testID="consent-agreed">{t('privacy.agreed', { date: formatDate(agreedAt) })}</Body>
      <Button kind="outlined" testID="consent-open-policy" onPress={onOpenPolicy} icon={t('common.iconInfo')} label={t('privacy.read')} />
      {onDownloadMine ? <Button kind="outlined" testID="export-mine" onPress={onDownloadMine} icon={t('common.iconDownload')} label={t('privacy.exportMine')} /> : null}
      {onExportFamily && role === 'owner' ? <Button kind="outlined" testID="export-family" onPress={onExportFamily} icon={t('common.iconDownload')} label={t('privacy.exportFamily')} /> : null}
      <Button kind="outlined" testID="consent-delete-account" onPress={onDeleteAccount} label={t('privacy.delete')} />
      <Heading>{t('privacy.complain')}</Heading>
      <Body>{t('privacy.complainBody')}</Body>
      <PrivacyContact />
      <Body muted>{t('privacy.correct')}</Body>
    </Screen>
  );
}
