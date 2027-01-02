import type { ReactNode } from 'react';
import { Modal, View } from 'react-native';
import { useColors } from './appearance.tsx';
import { KeyboardSafe } from './keyboard-safe.tsx';
import { useStatusBarTop } from './status-bar-top.ts';

/** A screen over the one it was opened from, which keeps its place and what was typed or ticked on it. Back closes it. React Native gives the window the activity's FLAG_SECURE. */
export function FullScreen({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const c = useColors();
  const top = useStatusBarTop();
  return (
    <Modal visible animationType="none" onRequestClose={onBack}>
      <KeyboardSafe style={{ backgroundColor: c.surface }}><View style={{ flex: 1, paddingTop: top, backgroundColor: c.surface }}>{children}</View></KeyboardSafe>
    </Modal>
  );
}
