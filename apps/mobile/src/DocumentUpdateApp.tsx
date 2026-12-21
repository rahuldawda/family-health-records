import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Body, Button } from './kit.tsx';

/** STORY-057 AC5 on Android: shown in place of a stored report whose version this build cannot read. Not an error; Back only (the update banner carries "Download" once it exists, STORY-089). */
export function DocumentUpdateApp({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <View>
      <Body testID="document-update-app">{t('common.iconInfo')} {t('document.updateApp')}</Body>
      <Button kind="outlined" testID="document-back" label={t('common.back')} onPress={onBack} />
    </View>
  );
}
