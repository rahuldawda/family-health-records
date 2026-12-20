import { useTranslation } from 'react-i18next';
import { BackButton, Screen, Title } from './kit.tsx';

/** A member or viewer who reaches FS-3, FS-4 or FS-6 by a stale link (A3): the words and Back. */
export function NotAllowedNotice({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen header={<BackButton testID="not-allowed-back" onPress={onBack} />}>
      <Title testID="not-allowed">{t('family.notAllowed')}</Title>
    </Screen>
  );
}
