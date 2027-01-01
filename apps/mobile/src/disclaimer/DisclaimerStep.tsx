import { View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, ScaleProvider, Screen, Title, useColors, useScale } from '../kit.tsx';
import { EmergencySlot } from '../home/EmergencySlot.tsx';

export interface DisclaimerStepProps {
  /** `checking`: the gate is deciding (Home is not drawn). `ready`: the step. `saving`: "I understand" was pressed. `error`: the save did not go through; the step stays. */
  status: 'checking' | 'ready' | 'saving' | 'error';
  look: 'standard' | 'calm';
  /** Offline the step looks and works the same (Decision 8): there is no reason line. */
  offline?: boolean;
  onUnderstand: () => void;
  onSignOut: () => void;
  /** The card is never behind the step: shown while checking too (Decision 2). */
  onEmergency: () => void;
}

/** S5-B5 screen A (STORY-090 AC2): "Please read". The page scrolls and the buttons sit below the text (nothing is pinned), in the person's own look. The wording is CN-4's (consent.read.*). */
export function DisclaimerStep(p: DisclaimerStepProps) {
  return <ScaleProvider scale={p.look}><Content {...p} /></ScaleProvider>;
}

function Content({ status, look, onUnderstand, onSignOut, onEmergency }: DisclaimerStepProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const saving = status === 'saving';
  if (status === 'checking') {
    return (
      <Screen>
        <Body testID="disclaimer-checking" muted live>{t('common.loading')}</Body>
        <EmergencySlot look={look} onOpen={onEmergency} testId="disclaimer-emergency" />
      </Screen>
    );
  }
  return (
    <Screen>
      <View testID="disclaimer-screen">
        <Title testID="disclaimer-title">{t('consent.read.title')}</Title>
        <Body testID="disclaimer-body">{t('consent.read.body')}</Body>
        <Text testID="disclaimer-bold" style={[sc.body, { color: c.onSurface, fontWeight: '700', marginBottom: 16 }]}>{t('consent.read.bold')}</Text>
        {status === 'error' ? <Banner error testID="disclaimer-error">{t('disclaimer.saveFailed')}</Banner> : null}
        <Button kind="primary" testID="disclaimer-understand" disabled={saving} onPress={onUnderstand} label={saving ? t('disclaimer.saving') : t('consent.read.cta')} />
        <View style={{ height: 16 }} />
        <EmergencySlot look={look} onOpen={onEmergency} testId="disclaimer-emergency" />
        <Button kind="text" testID="disclaimer-signout" onPress={onSignOut} label={t('home.signOut')} />
      </View>
    </Screen>
  );
}
