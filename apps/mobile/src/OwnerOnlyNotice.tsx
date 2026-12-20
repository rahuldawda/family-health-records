import { useTranslation } from 'react-i18next';
import { BackButton, Screen, Title } from './kit.tsx';

/** A stale link to an owner screen (STORY-062): the words and Back. */
export function OwnerOnlyNotice({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen header={<BackButton testID="owner-only-back" onPress={onBack} />}>
      <Title testID="owner-only">{t('family.ownerOnly')}</Title>
    </Screen>
  );
}
