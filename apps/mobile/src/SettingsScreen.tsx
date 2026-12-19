import { useTranslation } from 'react-i18next';
import { BackButton, Button, Title } from './kit.tsx';
import { LockSettings, type LockSettingsProps } from './LockSettings.tsx';

/** Settings (SC-5): a title, Back at the top like every other screen, Lock the app and Your privacy. */
export function SettingsScreen(p: Omit<LockSettingsProps, 'top' | 'children'> & { onBack: () => void; onOpenPrivacy: () => void }) {
  const { t } = useTranslation();
  const { onBack, onOpenPrivacy, ...lock } = p;
  return (
    <LockSettings {...lock} header={<BackButton testID="settings-back" onPress={onBack} />} top={<Title>{t('settings.title')}</Title>}>
      <Button kind="outlined" testID="settings-privacy" onPress={onOpenPrivacy} icon={t('common.iconInfo')} label={t('settings.yourPrivacy')} />
    </LockSettings>
  );
}
