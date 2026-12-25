// JS side of the keyboard-inset module (STORY-014 AC-2): an empty view that reports, through onOverlap, how much of its own area the keyboard covers, in whichever window it is drawn (the app's or a sheet's).
import { requireNativeView } from 'expo';
import type { ComponentType, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { KeyboardOverlapEvent } from '@fhr/core';

export type KeyboardInsetProps = { style?: StyleProp<ViewStyle>; pointerEvents?: 'none'; onOverlap: (e: { nativeEvent: KeyboardOverlapEvent }) => void };

export const KeyboardInsetView: ComponentType<KeyboardInsetProps> = requireNativeView<KeyboardInsetProps>('FhrKeyboardInset');

/** STORY-014: put around a text field, it focuses the field and opens its keyboard once per opening (`open` going false ends one), when the field's own window (a sheet's too) is ready. */
export const FocusOnOpenView: ComponentType<{ open: boolean; children?: ReactNode }> = requireNativeView<{ open: boolean; children?: ReactNode }>('FhrFocusOnOpen');

/** STORY-009, STORY-014: put around a text field, a swipe up or down that starts on it scrolls the page. */
export const ScrollOverFieldView: ComponentType<{ children?: ReactNode }> = requireNativeView<{ children?: ReactNode }>('FhrScrollOverField');
