import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';
import { NewVersion } from './update/GetNewVersion.tsx';

/** STORY-110 design contract 2a and 2c (Android): `create-profile` refused because this app shows an older consent text. */
export function PersonNotAddedScreen(p: { name: string; isOwner: boolean; online?: boolean; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={<Button kind="text" testID="update-needed-back" label={t('common.back')} onPress={p.onBack} />}>
      <Title testID="update-needed-title">{t('consent.update.title')}</Title>
      <Body live testID="update-needed-not-saved">{t('family.agree.notSaved', { name: p.name })}</Body>
      <Body testID="update-needed-body">{t('consent.update.addBody', { name: p.name })}</Body>
      <NewVersion online={p.online ?? true} isOwner={p.isOwner} />
    </Screen>
  );
}
