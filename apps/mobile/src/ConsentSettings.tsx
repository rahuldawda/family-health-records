import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { BackButton, Body, Button, Heading, Screen, Title } from './kit.tsx';

export interface ConsentSettingsProps {
  agreedAt: string;
  policyVersion: string;
  onOpenPolicy: () => void;
  onDeleteAccount: () => void;
  onBack?: () => void;
}

/** CN-5 Your privacy. */
export function ConsentSettings({ agreedAt, policyVersion, onOpenPolicy, onDeleteAccount, onBack }: ConsentSettingsProps) {
  const { t } = useTranslation();
  return (
    <Screen>
      {onBack ? <BackButton testID="settings-back" onPress={onBack} /> : null}
      <Title>{t('privacy.title')}</Title>
      <Body testID="consent-agreed">{t('privacy.agreed', { date: formatDate(agreedAt), version: policyVersion })}</Body>
      <Button kind="outlined" testID="consent-open-policy" onPress={onOpenPolicy} label={t('common.iconLabel', { icon: t('common.iconInfo'), label: t('privacy.read') })} />
      <Button kind="outlined" testID="consent-delete-account" onPress={onDeleteAccount} label={t('common.iconLabel', { icon: t('common.iconDelete'), label: t('privacy.delete') })} />
      <Heading>{t('privacy.complain')}</Heading>
      <Body>{t('privacy.complainBody')}</Body>
      <Body muted>{t('privacy.correct')}</Body>
    </Screen>
  );
}
