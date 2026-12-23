import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';

/** STORY-110 design contract 2b (Android): `redeem-invite` refused because this app shows a replaced consent text. "Download the new version" needs the STORY-089 address, so it is not drawn and the help line says whom to ask (2c). */
export function JoinOutdatedScreen(p: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={<Button kind="text" testID="update-needed-back" label={t('common.back')} onPress={p.onBack} />}>
      <Title testID="update-needed-title">{t('consent.update.title')}</Title>
      <Body live testID="update-needed-not-joined">{t('consent.update.notJoined')}</Body>
      <Body testID="update-needed-body">{t('consent.update.joinBody')}</Body>
      <Body testID="update-needed-link">{t('consent.update.joinLink')}</Body>
      <Body testID="update-needed-help" muted>{t('consent.update.askNew')}</Body>
    </Screen>
  );
}
