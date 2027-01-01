import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type TextStyle } from 'react-native';
import { Text } from './text.tsx';
import type { FamilyApi, PersonChoiceController } from '@fhr/core';
import { PersonBar, PersonLoadState, WhoseLoaded } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { gap, radius, space, type } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { useTitleCap } from './title-cap.ts';
import { AddReportFab, fabReserve } from './home/AddReportFab.tsx';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { HomeResults } from './home/HomeResults.tsx';
import { touches, useReleaseOnLeave } from './home/steady.ts';
import { ShowDoctorSlot } from './home/ShowDoctorSlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { setHomeScroller } from './home/home-scroll.ts';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';
import { UpdateSlot } from './update/UpdateSlot.tsx';

// Font: Noto Sans is the design choice (tokens.md 5.1) but is not bundled yet; the system font is used
// until it is (tracked in docs/STATUS.md, needed before Hindi in v1.1).
/** The slice 1 "2 pages" box: the Android smoke flows read it in the E2E build; a release build without that flag never shows it. */
const testBoxShown = (): boolean => process.env.EXPO_PUBLIC_E2E_STANDIN === '1' || typeof __DEV__ === 'undefined' || __DEV__;

/** Signed-in Home, in the order of NAVIGATION "Home region order" (STORY-120): the emergency card before everything that waits for an answer, then the results, drawn together. Settings and "Sign out" are under More. */
export function HomeScreen({ onOpenEmergency, choice, online = true, addReport, footer, token, family }: { /** Not drawn here (STORY-120 AC2): Settings is under More and "Sign out" is in Settings. The slot tests of STORY-093 still hand them over. */ onSignOut?: () => void; onOpenSettings?: () => void; /** "Whose reports?" (S5-B4): the session's person choice; the button is drawn once it has loaded and two people can be chosen. */ choice?: PersonChoiceController; online?: boolean; onOpenEmergency?: () => void; /** The way into "Add a report" (S5-A7): given only to a person who may add. */ addReport?: { canAdd: boolean; unavailable?: boolean; onOpen: () => void; focusKey?: number } ; /** The disclaimer footer (STORY-090), passed in by the app, so Home itself draws only its own parts. */ footer?: ReactNode; /** The reads of the Values to check card (S5-A11). */ token?: () => Promise<string | null>; family?: FamilyApi } = {}) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(choice);
  const c = useColors();
  // targetSdk 36 draws edge to edge: keep content clear of the status and navigation bars.
  const insets = useSafeAreaInsets();
  // the pinned button never covers any control: the scroll area ends above it (its height at this font scale, its margin and the bottom inset), scrolled or not (NAVIGATION 11.3, rule 5)
  const { width, fontScale } = useWindowDimensions();
  const cap = useTitleCap(type.headline.size, type.headline.lineHeight);
  useReleaseOnLeave();
  const reserve = addReport?.canAdd === true || addReport?.unavailable === true ? fabReserve(fontScale, addReport?.canAdd !== true) : 0;
  return (
    <View {...touches} style={{ flex: 1, backgroundColor: c.surface }}>
    <ScrollView
      ref={setHomeScroller}
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, marginBottom: reserve }}
      contentContainerStyle={[
        { flexGrow: 1, paddingTop: insets.top + gap.top, paddingBottom: reserve > 0 ? space[4] : insets.bottom + space[4], paddingLeft: insets.left + space[4], paddingRight: insets.right + space[4] },
      ]}
    >
      <UpdateSlot />
      {choice ? <><WhoseLoaded choice={choice} /><PersonBar choice={choice} tab="home" online={online} part="button" /></> : null}
      <Text accessibilityRole="header" testID="home-title" maxFontSizeMultiplier={cap.maxFontSizeMultiplier} style={[styles.title, cap.style, { color: c.onSurface }]}>
        {t('home.title')}
      </Text>
      {/* large text on a narrow window: it would take four lines before the emergency card (STORY-120; the web's rule, a window of 14 em, the em following the text size) */}
      {width > 14 * 16 * fontScale ? <Text style={[styles.body, styles.tagline, { color: c.onSurfaceVariant }]}>{t('home.tagline')}</Text> : null}
      <ShowDoctorSlot />
      <EmergencySlot onOpen={onOpenEmergency} />
      {/* what is said about the person choice stands below the emergency card, never above it (NAVIGATION rule 11) */}
      {choice ? <PersonBar choice={choice} tab="home" online={online} part="notices" /> : null}
      {choice && pc?.status === 'error' ? <PersonLoadState choice={choice} online={online} /> : null}
      {/* "Add a report" floats in Standard and does not wait for the results */}
      <HomeResults choice={choice} hasCard={!!(choice && token)}>
        {(onCounts) => (
          <>
            {/* OD-046: while a value waits, "Values to check" stands above the results; when nothing waits it draws nothing */}
            <ValuesToCheckSlot look="standard" choice={choice} token={token} online={online} family={family} onAnswered={onCounts} />
            <SummarySlot />
          </>
        )}
      </HomeResults>
      {testBoxShown() ? (
        <View style={[styles.card, { backgroundColor: c.surfaceContainer }]}>
          <Text testID="home-pages" style={[styles.body, { color: c.onSurface }]}>
            {t('common.pages', { count: 2 })}
          </Text>
        </View>
      ) : null}
      {footer ? <><View style={{ flex: 1 }} />{footer}</> : null}
    </ScrollView>
    {/* drawn after the scroll content, so TalkBack reaches it last (design A) */}
    <AddReportFab canAdd={addReport?.canAdd} unavailable={addReport?.unavailable} onOpen={addReport?.onOpen} focusKey={addReport?.focusKey} look="standard" />
    </View>
  );
}

const weight = (w: number) => String(w) as TextStyle['fontWeight'];

// Same rhythm as the web screen: title to tagline space[4], tagline to card gap.section. Only people in Standard see this screen.
const styles = StyleSheet.create({
  title: {
    fontSize: type.headline.size,
    lineHeight: type.headline.lineHeight,
    fontWeight: weight(type.headline.weight),
    marginBottom: space[4],
  },
  body: { fontSize: type.body.size, lineHeight: type.body.lineHeight, fontWeight: weight(type.body.weight) },
  tagline: { marginBottom: gap.section },
  card: { padding: space[4], borderRadius: radius.surface },
});
