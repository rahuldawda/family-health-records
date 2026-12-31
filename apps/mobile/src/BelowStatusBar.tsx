// The app draws edge to edge (targetSdk 36), so a page's text would scroll up behind the phone's clock and battery, and what a screen scrolls to could stop there. Everything of the app therefore starts below the status bar:
// the area behind it keeps the page's own colour, and the screens inside read a top inset of 0. A `Modal` is a window of its own and leaves the room itself (`useStatusBarTop`).
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from './appearance.tsx';
import { StatusBarTop } from './status-bar-top.ts';

export function BelowStatusBar({ children }: { children: ReactNode }) {
  const c = useColors();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const inside = useMemo(() => ({ top: 0, bottom, left, right }), [bottom, left, right]);
  return (
    <StatusBarTop.Provider value={top}>
      <SafeAreaInsetsContext.Provider value={inside}>
        <View style={{ flex: 1, paddingTop: top, backgroundColor: c.surface }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </StatusBarTop.Provider>
  );
}
