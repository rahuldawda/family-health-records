import { createContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from './text.tsx';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radius, space, typeCalm } from '@fhr/ui';
import { CalmIcon } from './CalmIcons.tsx';
import { useLargeText } from './large-text.ts';
import { Banner, useColors } from './kit.tsx';
import { setHomeScroller } from './home/home-scroll.ts';
import { useTopWhenStopped } from './top-on-change.ts';

/** True inside the shell's own scroll area (large text): a tab's content then does not scroll on its own. */
export const InShellScroll = createContext(false);
/** That scroll area itself, so a tab's content can scroll to a place in it (the Reports year jump and Back). */
export const ShellScrollRef = createContext<RefObject<ComponentRef<typeof ScrollView> | null> | null>(null);

export { largeTextFor, useLargeText } from './large-text.ts';
export type CalmTabName = 'home' | 'reports' | 'trends';
const TAB_MIN_HEIGHT = 72;

/** The tab and Settings icons: the shared drawn icon in a 32 dp box, hidden from TalkBack, with the test ids the shell tests read. */
function TabIcon({ tab, on }: { tab: CalmTabName | 'settings'; on: boolean }) {
  const c = useColors();
  return (
    <View testID={tab === 'settings' ? 'calm-settings-icon' : `calm-tab-icon-${tab}`} importantForAccessibility="no" accessibilityElementsHidden style={{ width: 32, height: 32 }}>
      <CalmIcon name={tab} color={tab === 'settings' ? c.primary : on ? c.onPrimaryContainer : c.onSurfaceVariant} />
    </View>
  );
}

/** The Calm shell (STORY-073, Android): a top bar with Settings (icon and word), the screen, then exactly three tabs, Home, Reports and Trends. At large text the tabs are rows at the top of the content instead of a bottom bar, and the person button is a full-width row under them. */
export function CalmShell(p: { tab: CalmTabName; onTab: (t: CalmTabName) => void; /** Without it the bar has no Settings (a start without a connection). */ onSettings?: () => void; /** The person button (S5-B4), drawn at the start of the top bar, or at large text in the scroll area after the tab rows; and the zero-size signal that the people have settled. */ personBar?: ReactNode; loaded?: ReactNode; online?: boolean; offlineWords?: 'phone' | 'page'; largeText?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const detected = useLargeText();
  const large = p.largeText ?? detected;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // one scroll area, two readers: the Reports list (`scroll`) and Back from a trend to its card (`setHomeScroller`)
  const shellScroller = (s: ComponentRef<typeof ScrollView> | null) => { scroll.current = s; if (large) setHomeScroller(s); };
  useTopWhenStopped(scroll, large);
  // Large text: the tab rows stand above the page, so a pressed tab opens its page at the page's own top, as on the web (design, section 148). The room under that top is at
  // least a screen, so that a short or still loading page can be scrolled there. Back and a page that leaves by itself press nothing and keep their place.
  const [pageStart, setPageStart] = useState<number | null>(null);
  const [viewHeight, setViewHeight] = useState<number | null>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    scroll.current?.scrollTo({ y: pageStart ?? 0, animated: false });
  }, [p.tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const onTab = (tab: CalmTabName) => { if (tab !== p.tab) pressed.current = true; p.onTab(tab); };
  const tabs: Array<[CalmTabName, string]> = [['home', t('calm.tab.home')], ['reports', t('calm.tab.reports')], ['trends', t('calm.tab.trends')]];
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: insets.top, paddingHorizontal: space[4], minHeight: 64 + insets.top, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {p.loaded}
        {/* The empty box stays at large text, so Settings stays at the right. */}
        <View style={{ flex: 1, marginRight: space[2] }}>{large ? null : p.personBar}</View>
        {p.onSettings ? (
          <Pressable
            accessibilityRole="button" accessibilityLabel={t('home.settings')} testID="settings-open" onPress={p.onSettings}
            style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3] }}
          >
            <TabIcon tab="settings" on={false} />
            <Text style={{ marginLeft: space[2], color: c.primary, fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: '500' }}>{t('home.settings')}</Text>
          </Pressable>
        ) : null}
      </View>
      {p.online === false ? <View style={{ paddingHorizontal: space[4] }}><Banner testID="offline-banner" icon={<View style={{ marginRight: space[2] }}><CalmIcon name="cloud_off" color={c.onPrimaryContainer} /></View>}>{p.offlineWords === 'page' ? t('common.offlineBanner') : t('common.offlineBannerPhone')}</Banner></View> : null}
      {/* One scroll area at every text size, and the page in the same place inside it: the text size can change while a chart, a sheet or typed words are open, and another element here would make React draw the page anew and drop
          them. At normal text it does not scroll: the page fills it and scrolls by itself.
          A height and not `flex`: back from large text React Native would keep the whole page's height (see the tab bar in kit.tsx), and its end could not be reached. */}
      <ScrollView ref={shellScroller} testID="calm-page-area" scrollEnabled={large} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} onLayout={(e) => setViewHeight(e.nativeEvent.layout.height)} contentContainerStyle={large ? { flexGrow: 1, paddingBottom: insets.bottom, ...(pageStart !== null && viewHeight !== null ? { minHeight: pageStart + viewHeight } : null) } : { height: '100%' }}>
        {large ? (
          // What stands above the page, measured for where the page starts. The box around it keeps that measure out of the scroll area's own children.
          <View>
            <View testID="calm-above-page" onLayout={(e) => setPageStart(e.nativeEvent.layout.height)}>
              <View accessibilityRole="tablist" accessibilityLabel={t('calm.tab.nav')} style={{ paddingTop: space[2], paddingBottom: space[4], paddingHorizontal: space[4] }}>
                {tabs.map(([tab, label]) => {
                  const on = p.tab === tab;
                  return (
                    <Pressable
                      key={tab} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} testID={`calm-tab-${tab}`} onPress={() => onTab(tab)}
                      style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAB_MIN_HEIGHT, marginBottom: space[2], paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radius.full, borderWidth: 1, borderColor: on ? 'transparent' : c.outline, backgroundColor: on ? c.primaryContainer : 'transparent' }}
                    >
                      <TabIcon tab={tab} on={on} />
                      <Text android_hyphenationFrequency="none" style={{ flex: 1, marginHorizontal: space[4], color: on ? c.primary : c.onSurfaceVariant, fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: on ? '700' : '400' }}>{label}</Text>
                      <View style={{ width: 24, height: 24 }}>{on ? <CalmIcon name="tick" color={c.onPrimaryContainer} /> : null}</View>
                    </Pressable>
                  );
                })}
              </View>
              {/* Beside Settings the button would be a few dp wide at large text and as tall as the screen (calm-mode.md, "Shell: large text and icons"). */}
              {p.personBar ? <View style={{ paddingHorizontal: space[4] }}>{p.personBar}</View> : null}
            </View>
          </View>
        ) : null}
        <ShellScrollRef.Provider value={large ? scroll : null}><InShellScroll.Provider value={large}>{p.children}</InShellScroll.Provider></ShellScrollRef.Provider>
      </ScrollView>
      {large ? null : (
        <View accessibilityRole="tablist" accessibilityLabel={t('calm.tab.nav')} style={{ flexDirection: 'row', backgroundColor: c.surfaceContainer, paddingBottom: insets.bottom }}>
          {tabs.map(([tab, label]) => {
            const on = p.tab === tab;
            return (
              <Pressable
                key={tab} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} testID={`calm-tab-${tab}`} onPress={() => p.onTab(tab)}
                style={{ flex: 1, minHeight: TAB_MIN_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingVertical: space[2], paddingHorizontal: space[1] }}
              >
                <View testID={on ? 'tab-pill' : undefined} style={{ paddingHorizontal: space[4], paddingVertical: space[1], borderRadius: radius.full, backgroundColor: on ? c.primaryContainer : 'transparent' }}><TabIcon tab={tab} on={on} /></View>
                <Text android_hyphenationFrequency="none" style={{ color: on ? c.primary : c.onSurfaceVariant, fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: on ? '700' : '400', textAlign: 'center' }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
