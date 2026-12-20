import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radius, space, typeCalm } from '@fhr/ui';
import { Banner, useColors } from './kit.tsx';

export type CalmTabName = 'home' | 'reports' | 'trends';
const TAB_MIN_HEIGHT = 72;

/** An icon drawn from shapes (no letters or words), so the label under it is the only text. */
function TabIcon({ tab, on }: { tab: CalmTabName | 'settings'; on: boolean }) {
  const c = useColors();
  const col = on ? c.onPrimaryContainer : c.onSurfaceVariant;
  const shapes: Record<string, ReactNode> = {
    home: <View style={{ width: 24, height: 18, marginTop: 6, borderWidth: 3, borderColor: col, borderRadius: radius.xs }} />,
    reports: <View style={{ width: 20, height: 26, borderWidth: 3, borderColor: col, borderRadius: radius.xs }} />,
    trends: <View style={{ width: 26, height: 20, borderLeftWidth: 3, borderBottomWidth: 3, borderColor: col }} />,
    settings: <View style={{ width: 22, height: 22, borderWidth: 3, borderColor: col, borderRadius: 11 }} />,
  };
  return <View testID={tab === 'settings' ? 'calm-settings-icon' : `calm-tab-icon-${tab}`} importantForAccessibility="no" accessibilityElementsHidden style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>{shapes[tab]}</View>;
}

/** The Calm shell (STORY-073, Android): a top bar with Settings (icon and word), the screen, then exactly three tabs, Home, Reports and Trends, each 72 dp or taller with its word in Calm type that may wrap. */
export function CalmShell(p: { tab: CalmTabName; onTab: (t: CalmTabName) => void; onSettings: () => void; online?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabs: Array<[CalmTabName, string]> = [['home', t('calm.tab.home')], ['reports', t('calm.tab.reports')], ['trends', t('calm.tab.trends')]];
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: insets.top, paddingHorizontal: space[4], minHeight: 64 + insets.top, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={t('home.settings')} testID="settings-open" onPress={p.onSettings}
          style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3] }}
        >
          <TabIcon tab="settings" on={false} />
          <Text style={{ marginLeft: space[2], color: c.primary, fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: '500' }}>{t('home.settings')}</Text>
        </Pressable>
      </View>
      {p.online === false ? <View style={{ paddingHorizontal: space[4] }}><Banner testID="offline-banner">{t('common.offlineBannerPhone')}</Banner></View> : null}
      <View style={{ flex: 1 }}>{p.children}</View>
      <View accessibilityRole="tablist" accessibilityLabel={t('calm.tab.nav')} style={{ flexDirection: 'row', backgroundColor: c.surfaceContainer, paddingBottom: insets.bottom }}>
        {tabs.map(([tab, label]) => {
          const on = p.tab === tab;
          return (
            <Pressable
              key={tab} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} testID={`calm-tab-${tab}`} onPress={() => p.onTab(tab)}
              style={{ flex: 1, minHeight: TAB_MIN_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingVertical: space[2], paddingHorizontal: space[1], borderRadius: radius.full, backgroundColor: on ? c.primaryContainer : 'transparent' }}
            >
              <TabIcon tab={tab} on={on} />
              <Text style={{ color: on ? c.onPrimaryContainer : c.onSurfaceVariant, fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: on ? '700' : '500', textAlign: 'center' }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
