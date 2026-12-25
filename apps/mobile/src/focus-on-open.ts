import { createElement, Fragment, type ComponentType, type ReactNode } from 'react';

export type OpenKeyboardView = ComponentType<{ open: boolean; children?: ReactNode }>;
let view: OpenKeyboardView | null = null;
/** Attached by app/index.tsx (modules/fhr-keyboard-inset), as the keyboard measure is, so that screens can be drawn without it in tests. */
export function attachFocusOnOpen(native: OpenKeyboardView | null): void {
  view = native;
}

/** Put around a text field that opens ready to type: its keyboard opens once per opening (`open` going false ends one). The native side decides the moment, so nothing here calls `focus()`: asked from JavaScript,
 * a sheet that is still opening can leave the field without a keyboard. Without the native view the field is drawn as it is, and a tap opens the keyboard.
 * Never `autoFocus`: it focuses while the field is being attached, and on Android typed letters could then be lost (run 51623598360; the cause is suspected, not proven). */
export function FocusOnOpen({ open, children }: { open: boolean; children?: ReactNode }) {
  return view ? createElement(view, { open }, children) : createElement(Fragment, null, children);
}
