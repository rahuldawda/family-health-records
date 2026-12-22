import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, useColorScheme, View, type TextStyle } from 'react-native';
import type { PersonChoiceController } from '@fhr/core';
import { PersonBar, PersonLoadState, WhoseLoaded } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { color, radius, space, type } from '@fhr/ui';
import { Button } from './kit.tsx';
import { AddReportFab } from './home/AddReportFab.tsx';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { ShowDoctorSlot } from './home/ShowDoctorSlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';

// Font: Noto Sans is the design choice (tokens.md 5.1) but is not bundled yet; the system font is used
// until it is (tracked in docs/STATUS.md, needed before Hindi in v1.1).
export function HomeScreen({ onSignOut, onOpenSettings, onOpenEmergency, choice, online = true, footer }: { onSignOut?: () => void; onOpenSettings?: () => void; /** "Whose reports?" (S5-B4): the session's person choice; the button is drawn once it has loaded and two people can be chosen. */ choice?: PersonChoiceController; online?: boolean; onOpenEmergency?: () => void; /** The disclaimer footer (STORY-090), passed in by the app, so Home itself draws only its own parts. */ footer?: ReactNode } = {}) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(choice);
  const c = color[useColorScheme() === 'dark' ? 'dark' : 'light'];
  // targetSdk 36 draws edge to edge: keep content clear of the status and navigation bars.
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: c.surface }}
      contentContainerStyle={[
        { flexGrow: 1, paddingTop: insets.top + space[6], paddingBottom: insets.bottom + space[4], paddingLeft: insets.left + space[4], paddingRight: insets.right + space[4] },
      ]}
    >
      {choice ? <><WhoseLoaded choice={choice} /><PersonBar choice={choice} tab="home" online={online} /></> : null}
      <Text accessibilityRole="header" testID="home-title" style={[styles.title, { color: c.onSurface }]}>
        {t('home.title')}
      </Text>
      <Text style={[styles.body, styles.tagline, { color: c.onSurfaceVariant }]}>{t('home.tagline')}</Text>
      {choice && pc?.status === 'error' ? <PersonLoadState choice={choice} online={online} /> : null}
      <ShowDoctorSlot />
      <SummarySlot />
      <ValuesToCheckSlot />
      <EmergencySlot onOpen={onOpenEmergency} />
      <AddReportFab />
      <View style={[styles.card, { backgroundColor: c.surfaceContainer }]}>
        <Text testID="home-pages" style={[styles.body, { color: c.onSurface }]}>
          {t('common.pages', { count: 2 })}
        </Text>
      </View>
      {onOpenSettings ? <Button kind="outlined" testID="settings-open" onPress={onOpenSettings} label={t('home.settings')} /> : null}
      {onSignOut ? <Button kind="text" testID="signout-button" onPress={onSignOut} label={t('home.signOut')} /> : null}
      {footer ? <><View style={{ flex: 1 }} />{footer}</> : null}
    </ScrollView>
  );
}

const weight = (w: number) => String(w) as TextStyle['fontWeight'];

// Same rhythm as the web screen: title to tagline space[4], tagline to card space[5].
const styles = StyleSheet.create({
  title: {
    fontSize: type.headline.size,
    lineHeight: type.headline.lineHeight,
    fontWeight: weight(type.headline.weight),
    marginBottom: space[4],
  },
  body: { fontSize: type.body.size, lineHeight: type.body.lineHeight, fontWeight: weight(type.body.weight) },
  tagline: { marginBottom: space[5] },
  card: { padding: space[4], borderRadius: radius.md },
});
