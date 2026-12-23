import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';
import { NewVersion } from './update/GetNewVersion.tsx';

/** STORY-110 design contract 2b and 2c (Android): `redeem-invite` refused because this app shows a replaced consent text. */
export function JoinOutdatedScreen(p: { online?: boolean; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={<Button kind="text" testID="update-needed-back" label={t('common.back')} onPress={p.onBack} />}>
      <Title testID="update-needed-title">{t('consent.update.title')}</Title>
      <Body live testID="update-needed-not-joined">{t('consent.update.notJoined')}</Body>
      <Body testID="update-needed-body">{t('consent.update.joinBody')}</Body>
      <Body testID="update-needed-link">{t('consent.update.joinLink')}</Body>
      <NewVersion online={p.online ?? true} />
    </Screen>
  );
}
