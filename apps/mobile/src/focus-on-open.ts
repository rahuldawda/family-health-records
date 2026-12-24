import { useEffect, useRef, useState, type RefObject } from 'react';

/** For a text field that opens ready to type: give the returned function to its `onLayout`, and it asks for the focus once per opening (`open` going false ends an opening), when the field is laid out and `shown`
 * is true, whichever comes last. A later layout never takes the focus back.
 * Never `autoFocus`: it focuses while the field is being attached, and on Android typed letters could then be lost (run 51623598360; the cause is suspected, not proven). */
export function useFocusOnOpen(field: RefObject<{ focus: () => void } | null>, open: boolean, shown = true): () => void {
  const asked = useRef(false);
  const laidOut = useRef(false);
  const ask = () => {
    if (!open || !shown || !laidOut.current || asked.current) return;
    asked.current = true;
    field.current?.focus();
  };
  useEffect(() => { if (!open) { asked.current = false; laidOut.current = false; } }, [open]);
  useEffect(ask, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  return () => { laidOut.current = true; ask(); };
}

/** Tells when the app's own window loses the focus. Attached by app/index.tsx (`AppState` "blur"), as the keyboard measure is, so that screens can be drawn without it in tests. Returns the way to stop listening. */
export type WindowBlur = (lost: () => void) => () => void;
let windowBlur: WindowBlur | null = null;
export function attachWindowBlur(listen: WindowBlur | null): void {
  windowBlur = listen;
}

/** For a field that opens together with its sheet: true once the app's own window has lost the focus, which is when the sheet's window (a `Modal` has its own) takes it. Android opens the keyboard only for the
 * window that has the focus, and a second `focus()` on a focused field does nothing, so the field must not ask earlier. The Modal's `onShow` can be too early: it is posted from `Dialog.show()`.
 * Call it in the component that mounts with the Modal. If the app had no focus to lose, it stays false and a tap opens the keyboard. */
export function useSheetHasFocus(): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => windowBlur?.(() => setHas(true)), []);
  return has;
}
