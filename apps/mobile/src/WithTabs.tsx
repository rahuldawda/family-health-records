import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { takeFocusKey } from './home/AddReportFab.tsx';
import { Icon } from './Icon.tsx';
import { Banner, Snackbar, TabBar, useSnackbarMs } from './kit.tsx';
import { useSide } from './look.ts';
import { focusNode } from './upload/focus.ts';
import type { AddReportEntry } from './upload/UploadHost.tsx';
import { AddEntryProvider } from './LoadState.tsx';

export type StandardTab = 'home' | 'reports' | 'trends' | 'family';

/**
 * The Standard frame of a signed-in screen: the content, the offline notice above it when offline, and the bottom bar (docs/design/look/components.md section 9): Home, Reports, Add, Trends, Family.
 * Add opens the flow over the page one is on. Someone who may not add has no such entry; while the family has never loaded it is off, and a press says why.
 */
export function WithTabs({ current, go, children, online = true, add }: { current: StandardTab; go: (w: StandardTab) => void; children: React.ReactNode; online?: boolean; add?: AddReportEntry }) {
  const { t } = useTranslation();
  const side = useSide();
  const addRef = useRef<unknown>(null);
  const [why, setWhy] = useState(false);
  const shown = useSnackbarMs();
  const focusKey = add?.focusKey;
  // back from the flow: TalkBack goes to the entry it was opened with
  useEffect(() => { if (takeFocusKey(focusKey)) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, addRef.current); }, [focusKey]);
  const off = add?.unavailable === true && !add.canAdd;
  return (
    <View style={{ flex: 1 }}>
      {/* the same words and a polite announcement as the web; what is on screen stays (contract S5-B8 section 4, NAVIGATION 11.2) */}
      {online ? null : <View style={{ paddingHorizontal: side, paddingTop: space[2] }}><Banner testID="offline-banner" icon={<View style={{ marginRight: space[3] }}><Icon name="offline" /></View>}>{t('common.offlineBanner')}</Banner></View>}
      <View style={{ flex: 1 }}><AddEntryProvider value={add}>{children}</AddEntryProvider>{why ? <Snackbar testID="add-report-reason" message={t('upload.entryOffline')} durationMs={shown} onDismiss={() => setWhy(false)} /> : null}</View>
      <TabBar
        current={current}
        tabs={[
          { id: 'home', label: t('nav.home'), testID: 'tab-home', onPress: () => go('home') },
          { id: 'reports', label: t('reports.title'), testID: 'tab-reports', onPress: () => go('reports') },
          ...(add && (add.canAdd || off) ? [{ id: 'add' as const, label: t('look.phone.add'), spoken: t('upload.open'), testID: 'add-report', button: true, disabled: off, reason: off ? t('upload.entryOffline') : undefined, nodeRef: (n: unknown) => { addRef.current = n; }, onPress: () => (off ? setWhy(true) : add.onOpen()) }] : []),
          { id: 'trends', label: t('trends.title'), testID: 'tab-trends', onPress: () => go('trends') },
          { id: 'family', label: t('nav.family'), testID: 'tab-family', onPress: () => go('family') },
        ]}
      />
    </View>
  );
}
