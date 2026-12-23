import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { CalmIcon } from './CalmIcons.tsx';
import { Banner, TabBar, useColors } from './kit.tsx';

/** The Standard frame of a signed-in screen: the content, the offline banner above it when offline, and the bottom tabs, in the order of docs/design/NAVIGATION.md: Home, Reports, Trends, More. */
export function WithTabs({ current, go, children, online = true }: { current: 'home' | 'reports' | 'trends' | 'more'; go: (w: 'home' | 'reports' | 'trends' | 'more') => void; children: React.ReactNode; online?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <View style={{ flex: 1 }}>
      {/* Standard offline banner (contract S5-B8 section 4, NAVIGATION 11.2): the same words and a polite announcement as the web; what is on screen, a drawn summary included, stays */}
      {online ? null : <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}><Banner testID="offline-banner" icon={<View style={{ marginRight: space[2] }}><CalmIcon name="cloud_off" color={c.onPrimaryContainer} /></View>}>{t('common.offlineBanner')}</Banner></View>}
      <View style={{ flex: 1 }}>{children}</View>
      <TabBar
        current={current}
        tabs={[{ id: 'home', label: t('nav.home'), testID: 'tab-home', onPress: () => go('home') }, { id: 'reports', label: t('reports.title'), testID: 'tab-reports', onPress: () => go('reports') }, { id: 'trends', label: t('trends.title'), testID: 'tab-trends', onPress: () => go('trends') }, { id: 'more', label: t('nav.more'), testID: 'tab-more', onPress: () => go('more') }]}
      />
    </View>
  );
}
