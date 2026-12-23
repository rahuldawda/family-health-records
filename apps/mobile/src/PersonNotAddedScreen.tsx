import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';

/** STORY-110 design contract 2a (Android): `create-profile` refused because this app shows an older consent text. "Download the new version" needs STORY-089, so it is not drawn yet. */
export function PersonNotAddedScreen(p: { name: string; isOwner: boolean; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={<Button kind="text" testID="update-needed-back" label={t('common.back')} onPress={p.onBack} />}>
      <Title testID="update-needed-title">{t('consent.update.title')}</Title>
      <Body live testID="update-needed-not-saved">{t('family.agree.notSaved', { name: p.name })}</Body>
      <Body testID="update-needed-body">{t('consent.update.addBody', { name: p.name })}</Body>
      {!p.isOwner ? <Body testID="update-needed-help" muted>{t('consent.update.help')}</Body> : null}
    </Screen>
  );
}
