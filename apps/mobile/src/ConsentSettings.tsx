import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { Body, Button, Heading, Screen, Title } from './kit.tsx';

export interface ConsentSettingsProps {
  agreedAt: string;
  policyVersion: string;
  onOpenPolicy: () => void;
  onDeleteAccount: () => void;
}

/** CN-5 Your privacy. */
export function ConsentSettings({ agreedAt, policyVersion, onOpenPolicy, onDeleteAccount }: ConsentSettingsProps) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Title>{t('privacy.title')}</Title>
      <Body testID="consent-agreed">{t('privacy.agreed', { date: formatDate(agreedAt), version: policyVersion })}</Body>
      <Button kind="outlined" testID="consent-open-policy" onPress={onOpenPolicy} label={t('privacy.read')} />
      <Button kind="outlined" testID="consent-delete-account" onPress={onDeleteAccount} label={t('privacy.delete')} />
      <Heading>{t('privacy.complain')}</Heading>
      <Body>{t('privacy.complainBody')}</Body>
      <Body muted>{t('privacy.correct')}</Body>
    </Screen>
  );
}
