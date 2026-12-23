// STORY-014 AC-2: keeps its content above the keyboard, once for the app's window (app/index.tsx) and once inside each sheet that has a field, as a sheet is a window of its own.
// The measure is the native view of modules/fhr-keyboard-inset, attached by app/index.tsx so that screens can be drawn without it in tests; without it nothing moves.
import { useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { keyboardOverlap } from '@fhr/core';
import type { KeyboardInsetProps } from '../modules/fhr-keyboard-inset/index.ts';

let measure: ComponentType<KeyboardInsetProps> | null = null;
export function attachKeyboardMeasure(view: ComponentType<KeyboardInsetProps> | null): void {
  measure = view;
}

export function KeyboardSafe(p: { style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [overlap, setOverlap] = useState(0);
  const Measure = measure;
  return (
    <View style={[{ flex: 1 }, p.style]}>
      {Measure ? <Measure style={StyleSheet.absoluteFill} pointerEvents="none" onOverlap={(e) => setOverlap(keyboardOverlap(e.nativeEvent))} /> : null}
      <View style={[{ flex: 1 }, p.contentStyle, { paddingBottom: overlap }]}>{p.children}</View>
    </View>
  );
}
