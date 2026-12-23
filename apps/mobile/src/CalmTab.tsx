import { useContext, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { FamilyApi, PersonChoiceController, RoleWord } from '@fhr/core';
import { space, typeCalm } from '@fhr/ui';
import { InShellScroll, ShellScrollRef, type CalmTabName } from './CalmShell.tsx';
import { DisclaimerFooter } from './DisclaimerFooter.tsx';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { useSummary } from './summary/SummaryProvider.tsx';
import { setHomeScroller } from './home/home-scroll.ts';
import { AddReportFab } from './home/AddReportFab.tsx';
import { useColors } from './kit.tsx';
import { HostScrollContext } from './reports/hostScroll.ts';
import { UpdateSlot } from './update/UpdateSlot.tsx';
import { ReportsContent } from './reports/ReportsTab.tsx';
import { useTitleCap } from './title-cap.ts';

/** One Calm tab's content until slice 5 fills it: its title and the design's empty, loading, offline or load-failure state, in Calm type. */
export function CalmTab(p: { /** The Reports tab's list (S5-B9). Without it Reports keeps its empty state. */ reports?: { api: FamilyApi; token: () => Promise<string | null>; online: boolean; choice: PersonChoiceController; onOpenReport: (documentId: string) => void; returnTo: string | null; onReturned?: () => void }; tab: CalmTabName; /** The Values to check card (S5-A11), Home only. */ review?: ReactNode; /** False unless the counts say the Home person has no value at all: "No results yet" is shown only then (NAVIGATION 11.4). Default true. */ homeEmpty?: boolean; status: 'empty' | 'loading' | 'error' | 'offline'; /** Set when the people or the stored choice could not load (S5-B4): shown in place of the content, with its own retry. */ personState?: ReactNode; /** The "not saved" line and the "person gone" message (S5-B4), at the top of the content. */ notices?: ReactNode; role: RoleWord; viewing?: 'own' | 'other'; online?: boolean; onRetry?: () => void; onOpenEmergency?: () => void; /** The way into "Add a report" (S5-A7), Home only: an outlined full-width button in the flow, never for a viewer. */ addReport?: { canAdd: boolean; unavailable?: boolean; onOpen: () => void; focusKey?: number } }) {
  const { t } = useTranslation();
  const c = useColors();
  const cap = useTitleCap(typeCalm.headline.size, typeCalm.headline.lineHeight);
  const inShell = useContext(InShellScroll);
  // S5-B8: with the summary mounted, Calm Home's results are its two sections and states, not the interim "no results" line.
  const summaryHere = useSummary() !== null && p.tab === 'home';
  // where the Reports list lives: this tab's own scroll area, or (large text) the shell's, in which this content starts below the tab rows
  const shellScroll = useContext(ShellScrollRef);
  const ownScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tabScroller = (s: ComponentRef<typeof ScrollView> | null) => { ownScroll.current = s; setHomeScroller(s); };
  const [contentTop, setContentTop] = useState<number | null>(null);
  const titleRef = useRef<ComponentRef<typeof Text>>(null);
  const focusTitle = () => { const h = titleRef.current ? findNodeHandle(titleRef.current) : null; if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100); };
  const hostScroll = inShell && shellScroll ? { ref: shellScroll, top: contentTop } : { ref: ownScroll, top: 0 };
  const title = { home: t('calm.tab.home'), reports: t('calm.tab.reports'), trends: t('calm.tab.trends') }[p.tab];
  const body = { color: c.onSurface, fontSize: typeCalm.body.size, lineHeight: typeCalm.body.lineHeight, marginBottom: space[4] } as const;
  const otherOffline = p.online === false && p.viewing === 'other';
  // At large text the shell's own scroll area holds the tab rows and this content, so it does not scroll on its own.
  const content = (
    <>
      {p.tab === 'home' ? <UpdateSlot look="calm" /> : null}
      {p.notices}
      <Text ref={titleRef} accessibilityRole="header" testID={p.tab === 'home' ? 'home-title' : p.tab === 'reports' ? 'reports-title' : undefined} maxFontSizeMultiplier={cap.maxFontSizeMultiplier} style={{ color: c.onSurface, ...cap.style, fontWeight: '700', marginBottom: space[4] }}>{title}</Text>
      {p.personState}
      {p.tab === 'home' ? <SummarySlot look="calm" /> : null}
      {p.tab === 'home' ? p.review : null}
      {p.tab === 'home' ? <EmergencySlot look="calm" onOpen={p.onOpenEmergency} /> : null}
      {p.status === 'loading' ? <Text accessibilityLiveRegion="polite" style={body}>{t('common.loading')}</Text> : null}
      {p.status === 'error' ? (
        <>
          <Text accessibilityRole="alert" style={body}>{t('common.loadFailed')}</Text>
          <Pressable
            accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} testID="calm-retry" onPress={p.onRetry}
            style={{ minHeight: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: c.primary, paddingHorizontal: space[5] }}
          >
            <Text style={{ color: c.onPrimary, fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: '500' }}>{t('common.tryAgain')}</Text>
          </Pressable>
        </>
      ) : null}
      {p.status === 'offline' ? <Text accessibilityLiveRegion="polite" style={body}>{t('calm.tab.nothingSavedPhone')}</Text> : null}
      {p.tab === 'reports' && p.reports && p.status === 'empty' && !p.personState ? <HostScrollContext.Provider value={hostScroll}><ReportsContent {...p.reports} frame="inline" onMissingGone={focusTitle} role={p.role} addReport={<AddReportFab canAdd={p.addReport?.canAdd} unavailable={p.addReport?.unavailable} onOpen={p.addReport?.onOpen} focusKey={p.addReport?.focusKey} look="calm" />} /></HostScrollContext.Provider> : null}
      {p.status === 'empty' && !p.personState && otherOffline && !(p.tab === 'reports' && p.reports) ? <Text style={body}>{t('calm.tab.otherOffline')}</Text> : null}
      {p.status === 'empty' && !p.personState && !otherOffline && !summaryHere && !(p.tab === 'reports' && p.reports) ? (
        <>
          {p.tab === 'home' && p.homeEmpty === false ? null : <Text style={body}>{p.tab === 'reports' ? t('calm.tab.noReports') : t('calm.tab.noResults')}</Text>}
          {p.tab === 'reports' && p.role === 'viewer' ? <Text style={[body, { color: c.onSurfaceVariant }]}>{t('calm.tab.askFamily')}</Text> : null}
        </>
      ) : null}
      {/* A short page: the spacer takes the free height, so the footer sits at the bottom (NAVIGATION 11.3, rule 4); a long page has none to take, so the footer follows the content. */}
      {p.tab === 'home' ? <><AddReportFab canAdd={p.addReport?.canAdd} unavailable={p.addReport?.unavailable} onOpen={p.addReport?.onOpen} focusKey={p.addReport?.focusKey} look="calm" /><View style={{ flex: 1 }} /><DisclaimerFooter mode="calm" /></> : null}
    </>
  );
  return inShell
    ? <View onLayout={(e) => setContentTop(e.nativeEvent.layout.y)} style={{ padding: space[4], flexGrow: 1 }}>{content}</View>
    : <ScrollView ref={tabScroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], flexGrow: 1 }}>{content}</ScrollView>;
}
