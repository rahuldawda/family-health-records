// JS side of the keyboard-inset module (STORY-014 AC-2): an empty view that reports, through onOverlap, how much of its own area the keyboard covers, in whichever window it is drawn (the app's or a sheet's).
import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { KeyboardOverlapEvent } from '@fhr/core';

export type KeyboardInsetProps = { style?: StyleProp<ViewStyle>; pointerEvents?: 'none'; onOverlap: (e: { nativeEvent: KeyboardOverlapEvent }) => void };

export const KeyboardInsetView: ComponentType<KeyboardInsetProps> = requireNativeView<KeyboardInsetProps>('FhrKeyboardInset');
