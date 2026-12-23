import { useTranslation } from 'react-i18next';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { Body, Button, Screen, Title } from './kit.tsx';
import { YourData, type YourDataProps } from './YourData.tsx';

/** STORY-110 AC7 (Android): this app does not hold the current text, so it never asks for agreement (design contract STORY-110, 2). "Download the new version" needs the STORY-089 address, so it is not drawn and the help line says whom to ask (2c); the owner has nobody to ask. */
export function UpdateNeededScreen(p: { familyCanSee: boolean; isOwner?: boolean; onSignOut: () => void; onEmergency: () => void } & Omit<YourDataProps, 'busy'>) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Title testID="update-needed-title">{t('consent.update.title')}</Title>
      <Body testID="update-needed-body">{t('consent.update.body')}</Body>
      {p.familyCanSee ? <Body testID="consent-again-family">{t('consent.again.family')}</Body> : null}
      {p.isOwner ? null : <Body testID="update-needed-help" muted>{t('consent.update.askNew')}</Body>}
      <Button kind="text" testID="update-needed-signout" label={t('home.signOut')} onPress={p.onSignOut} />
      <EmergencySlot onOpen={p.onEmergency} testId="consent-again-emergency" />
      <YourData {...p} />
    </Screen>
  );
}
