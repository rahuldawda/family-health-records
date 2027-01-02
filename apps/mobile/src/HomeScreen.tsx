import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from './text.tsx';
import type { FamilyApi, PersonChoiceController } from '@fhr/core';
import { PersonBar, PersonLoadState, WhoseLoaded } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { layout, space, type, typeLook } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { useTitleCap } from './title-cap.ts';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { LatestLine } from './home/LatestLine.tsx';
import { useStacked } from './look.ts';
import { HomeResults } from './home/HomeResults.tsx';
import { touches, useReleaseOnLeave } from './home/steady.ts';
import { ShowDoctorSlot } from './home/ShowDoctorSlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { setHomeScroller } from './home/home-scroll.ts';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';
import { UpdateSlot } from './update/UpdateSlot.tsx';

/** The slice 1 "2 pages" box: the Android smoke flows read it in the E2E build; a release build without that flag never shows it. */
const testBoxShown = (): boolean => process.env.EXPO_PUBLIC_E2E_STANDIN === '1' || typeof __DEV__ === 'undefined' || __DEV__;

/**
 * Signed-in Home in Standard (STORY-120, STORY-132; docs/design/look/components.md section 9): the person's name with what is behind it, and the emergency card beside it, before everything that waits for an answer;
 * then the results, drawn together. "Add a report" is in the bottom bar.
 */
export function HomeScreen({ onOpenEmergency, choice, online = true, footer, instead, token, family, onOpenSettings, onOpenActivity }: { onOpenEmergency?: () => void; choice?: PersonChoiceController; online?: boolean; footer?: ReactNode; /** What stands where the results would be (a start without a connection). */ instead?: ReactNode; token?: () => Promise<string | null>; family?: FamilyApi; /** Behind the name. */ onOpenSettings?: () => void; onOpenActivity?: () => void; /** "Sign out" is in Settings. */ onSignOut?: () => void }) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(choice);
  const c = useColors();
  // targetSdk 36 draws edge to edge: keep content clear of the status and navigation bars.
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const stacked = useStacked();
  const side = width >= 390 ? layout.phoneSide : space[4];
  const big = width >= 390 ? typeLook.titlePhone : typeLook.titlePhoneNarrow;
  const cap = useTitleCap(big.size, big.lineHeight);
  useReleaseOnLeave();
  const menu = { onSettings: () => onOpenSettings?.(), onActivity: () => onOpenActivity?.() };
  return (
    <View {...touches} style={{ flex: 1, backgroundColor: c.surface }}>
    <ScrollView
      ref={setHomeScroller}
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space[2], paddingBottom: space[5], paddingLeft: insets.left + side, paddingRight: insets.right + side }}
    >
      <UpdateSlot />
      {choice ? <WhoseLoaded choice={choice} /> : null}
      {/* the card stands at the top of the row, so a name of two lines does not move it */}
      <View style={{ flexDirection: stacked ? 'column' : 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space[2] }}>
        {choice ? <PersonBar choice={choice} tab="home" online={online} part="button" menu={menu} /> : (
          <Text accessibilityRole="header" testID="home-title" maxFontSizeMultiplier={cap.maxFontSizeMultiplier} style={{ ...cap.style, color: c.onSurface, flexShrink: 1 }}>{t('nav.home')}</Text>
        )}
        <ShowDoctorSlot />
        <EmergencySlot corner onOpen={onOpenEmergency} />
      </View>
      {/* what is said about the person choice stands below the emergency card, never above it (NAVIGATION rule 11) */}
      {choice ? <PersonBar choice={choice} tab="home" online={online} part="notices" /> : null}
      {choice && pc?.status === 'error' ? <PersonLoadState choice={choice} online={online} /> : null}
      {instead}
      <HomeResults choice={choice} hasCard={!!(choice && token)}>
        {(onCounts) => (
          <>
            {/* OD-046: what waits for a check is said above the results; when nothing waits it draws nothing */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[2] }}>
              <LatestLine />
              <ValuesToCheckSlot look="standard" choice={choice} token={token} online={online} family={family} onAnswered={onCounts} />
            </View>
            <SummarySlot />
          </>
        )}
      </HomeResults>
      {testBoxShown() ? <Text testID="home-pages" style={{ fontSize: type.body.size, lineHeight: type.body.lineHeight, color: c.onSurface, marginTop: space[5] }}>{t('common.pages', { count: 2 })}</Text> : null}
      {footer ? <><View style={{ flex: 1, minHeight: space[6] }} />{footer}</> : null}
    </ScrollView>
    </View>
  );
}
