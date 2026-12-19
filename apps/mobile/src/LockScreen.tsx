import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';

/** CM-6 Locked: nothing from the app, no health text, one button. Cancelling the system prompt returns here. */
export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Title testID="lock-screen">{t('lock.title')}</Title>
      <Body>{t('lock.hint')}</Body>
      <Button kind="primary" testID="lock-unlock" onPress={onUnlock} label={t('lock.unlock')} />
    </Screen>
  );
}
