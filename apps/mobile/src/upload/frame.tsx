// The frame of every upload screen on the phone: the text scrolls, the actions (`footer`) are pinned AFTER it, so TalkBack reaches them last and the main action is always on screen, even at 200% text.
// The scroll padding at the bottom is at least the height of a main button plus space 4, so nothing is ever hidden behind the pinned actions (design G).
import type { ComponentRef, ReactNode, Ref } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@fhr/ui';
import { BackButton, ScaleProvider, useColors, useScale, type Scale } from '../kit.tsx';
import { useRegular } from '../regular-sizes.tsx';
import { useSide } from '../look.ts';

export function UploadFrame({ look, footer, testID, scrollRef, onBack, children }: { /** The look: the arrow at the top; what the phone's own Back does. */ onBack?: () => void; look?: Scale; footer?: ReactNode; testID?: string; /** The scrolling column, for a screen that has to scroll to something (the repeat warning). */ scrollRef?: Ref<ComponentRef<typeof ScrollView>>; children: ReactNode }) {
  return <ScaleProvider scale={look === 'calm' ? 'calm' : 'standard'}><Inner footer={footer} testID={testID} scrollRef={scrollRef} onBack={onBack}>{children}</Inner></ScaleProvider>;
}

function Inner({ footer, testID, scrollRef, onBack, children }: { onBack?: () => void; footer?: ReactNode; testID?: string; scrollRef?: Ref<ComponentRef<typeof ScrollView>>; children: ReactNode }) {
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const insets = useSafeAreaInsets();
  const room = useSide();
  const side = { paddingLeft: insets.left + room, paddingRight: insets.right + room };
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.surface }}>
      {sc.look && onBack ? <View style={{ paddingTop: insets.top + reg.gap.top, ...side }}><BackButton testID="upload-back" onPress={onBack} /></View> : null}
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ paddingTop: sc.look && onBack ? space[2] : insets.top + reg.gap.top, paddingBottom: sc.buttonMin + space[4], ...side }}>
        {children}
      </ScrollView>
      {footer ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.outlineVariant }, sc.look ? { borderTopWidth: 0 } : null]} contentContainerStyle={{ paddingTop: space[1], paddingBottom: insets.bottom + space[3], ...side }}>
          {footer}
        </ScrollView>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({ footer: { flexGrow: 0, maxHeight: '45%', borderTopWidth: StyleSheet.hairlineWidth } });
