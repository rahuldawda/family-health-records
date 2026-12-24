// JS side of the keyboard-inset module (STORY-014 AC-2): an empty view that reports, through onOverlap, how much of its own area the keyboard covers, in whichever window it is drawn (the app's or a sheet's).
import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { KeyboardOverlapEvent } from '@fhr/core';

export type KeyboardInsetProps = { style?: StyleProp<ViewStyle>; pointerEvents?: 'none'; onOverlap: (e: { nativeEvent: KeyboardOverlapEvent }) => void };

export const KeyboardInsetView: ComponentType<KeyboardInsetProps> = requireNativeView<KeyboardInsetProps>('FhrKeyboardInset');

/** STORY-014: focuses the text field with this native tag and asks for its keyboard once, when the field's own window (a sheet's too) has the focus. */
export const showKeyboard = (viewTag: number): Promise<void> => requireNativeModule<{ showKeyboard: (tag: number) => Promise<void> }>('FhrKeyboardInset').showKeyboard(viewTag);
