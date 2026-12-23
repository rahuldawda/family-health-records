// The frame of every upload screen on the phone: the text scrolls, the actions (`footer`) are pinned AFTER it, so TalkBack reaches them last and the main action is always on screen, even at 200% text.
// The scroll padding at the bottom is at least the height of a main button plus space 4, so nothing is ever hidden behind the pinned actions (design G).
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, space } from '@fhr/ui';
import { ScaleProvider, useColors, useScale, type Scale } from '../kit.tsx';

export function UploadFrame({ look, footer, testID, children }: { look?: Scale; footer?: ReactNode; testID?: string; children: ReactNode }) {
  return <ScaleProvider scale={look === 'calm' ? 'calm' : 'standard'}><Inner footer={footer} testID={testID}>{children}</Inner></ScaleProvider>;
}

function Inner({ footer, testID, children }: { footer?: ReactNode; testID?: string; children: ReactNode }) {
  const c = useColors();
  const sc = useScale();
  const insets = useSafeAreaInsets();
  const side = { paddingLeft: insets.left + space[4], paddingRight: insets.right + space[4] };
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + space[6], paddingBottom: Math.max(sc.buttonMin, size.targetMain) + space[4], ...side }}>
        {children}
      </ScrollView>
      {footer ? (
        <ScrollView style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.outlineVariant }]} contentContainerStyle={{ paddingTop: space[1], paddingBottom: insets.bottom + space[3], ...side }}>
          {footer}
        </ScrollView>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({ footer: { flexGrow: 0, maxHeight: '45%', borderTopWidth: StyleSheet.hairlineWidth } });
