import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { wrappableVersion } from '@fhr/core';
import { Body, Button, Heading, ScaleProvider, Screen, Title, useColors, useScale } from '../kit.tsx';
import { indiaDate } from '../indiaDate.ts';
import { UpdateSlot } from '../update/UpdateSlot.tsx';

export interface AboutScreenProps {
  /** The time of the acknowledgement as an ISO instant, when the account has one and it could be read; otherwise nothing is drawn (no placeholder, no error). */
  agreedOn: string | null;
  version: string;
  /** The app's working name, from one place (the catalogue key home.title). */
  appName: string;
  look?: 'standard' | 'calm';
  /** The third-party licences bundled with the app, as plain text generated at build (no network). */
  licences: string;
  onBack: () => void;
}

/** S5-B5 screen B (STORY-090 AC4): About and disclaimer. The text is bundled, so it shows offline; no footer here (the full text is the content). */
export function AboutScreen(p: AboutScreenProps) {
  return <ScaleProvider scale={p.look ?? 'standard'}><AboutContent {...p} /></ScaleProvider>;
}

function AboutContent({ agreedOn, version, appName, licences, look, onBack }: AboutScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const day = agreedOn ? indiaDate(agreedOn) : '';
  return (
    <Screen header={<Button kind="text" testID="aboutapp-back" onPress={onBack} label={t('common.back')} />}>
      <Title testID="aboutapp-title">{t('settings.about')}</Title>
      <Body testID="aboutapp-body">{t('consent.read.body')}</Body>
      <Text testID="aboutapp-bold" style={[sc.body, { color: c.onSurface, fontWeight: '700', marginBottom: 16 }]}>{t('consent.read.bold')}</Text>
      {day ? <Body testID="aboutapp-agreed">{t('disclaimer.agreedOn', { date: day })}</Body> : null}
      <Body testID="aboutapp-name">{appName}</Body>
      <Body testID="aboutapp-version">{t('disclaimer.version', { version: wrappableVersion(version) })}</Body>
      <UpdateSlot look={look} place="about" />
      <Heading>{t('disclaimer.licences')}</Heading>
      <Text testID="aboutapp-licences" style={[sc.body, { color: c.onSurfaceVariant }]}>{licences}</Text>
    </Screen>
  );
}
