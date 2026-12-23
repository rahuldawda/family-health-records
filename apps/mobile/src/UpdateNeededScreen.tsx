import { useTranslation } from 'react-i18next';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { Body, Button, Screen, Title } from './kit.tsx';
import { YourData, type YourDataProps } from './YourData.tsx';

/** STORY-110 AC7 (Android): this app does not hold the current text, so it never asks for agreement (design contract STORY-110, 2). "Download the new version" needs STORY-089, so it is not drawn yet. */
export function UpdateNeededScreen(p: { familyCanSee: boolean; onSignOut: () => void; onEmergency: () => void } & Omit<YourDataProps, 'busy'>) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Title testID="update-needed-title">{t('consent.update.title')}</Title>
      <Body testID="update-needed-body">{t('consent.update.body')}</Body>
      {p.familyCanSee ? <Body testID="consent-again-family">{t('consent.again.family')}</Body> : null}
      <Body testID="update-needed-help" muted>{t('consent.update.help')}</Body>
      <Button kind="text" testID="update-needed-signout" label={t('home.signOut')} onPress={p.onSignOut} />
      <EmergencySlot onOpen={p.onEmergency} testId="consent-again-emergency" />
      <YourData {...p} />
    </Screen>
  );
}
