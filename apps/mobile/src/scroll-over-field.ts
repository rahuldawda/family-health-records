import { createElement, Fragment, type ComponentType, type ReactNode } from 'react';

export type ScrollOverFieldNative = ComponentType<{ children?: ReactNode }>;
let view: ScrollOverFieldNative | null = null;
/** Attached by app/index.tsx (modules/fhr-keyboard-inset), as the keyboard measure is, so that screens can be drawn without it in tests. */
export function attachScrollOverField(native: ScrollOverFieldNative | null): void {
  view = native;
}

/** Put around EVERY text field: without it Android leaves a swipe that starts on a field with long words to the field, and the page does not scroll (the why: FhrScrollOverFieldView.kt). */
export function ScrollOverField({ children }: { children: ReactNode }) {
  return view ? createElement(view, null, children) : createElement(Fragment, null, children);
}
