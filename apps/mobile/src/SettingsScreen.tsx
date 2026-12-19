import { useTranslation } from 'react-i18next';
import { BackButton, Button } from './kit.tsx';
import { LockSettings, type LockSettingsProps } from './LockSettings.tsx';

/** Settings (SC-5): Lock the app, Your privacy, and a labelled Back. */
export function SettingsScreen(p: LockSettingsProps & { onBack: () => void; onOpenPrivacy: () => void }) {
  const { t } = useTranslation();
  const { onBack, onOpenPrivacy, ...lock } = p;
  return (
    <LockSettings {...lock}>
      <Button kind="outlined" testID="settings-privacy" onPress={onOpenPrivacy} label={t('common.iconLabel', { icon: t('common.iconInfo'), label: t('settings.yourPrivacy') })} />
      <BackButton testID="settings-back" onPress={onBack} />
    </LockSettings>
  );
}
