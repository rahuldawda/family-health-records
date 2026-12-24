import { useEffect, useRef, type RefObject } from 'react';

type Field = { focus: () => void };
/** Focuses a field and opens its keyboard. Attached by app/index.tsx (modules/fhr-keyboard-inset), as the keyboard measure is, so that screens can be drawn without it in tests. */
export type AskKeyboard = (field: Field) => void;
let askKeyboard: AskKeyboard | null = null;
export function attachKeyboardAsk(ask: AskKeyboard | null): void {
  askKeyboard = ask;
}

/** For a text field that opens ready to type: give the returned function to its `onLayout`, and it asks for the keyboard once per opening (`open` going false ends an opening). A later layout never takes the focus
 * back. When the keyboard may be asked for is the native side's to know: a plain `focus()` in a sheet that is still opening can leave the field focused without a keyboard.
 * Never `autoFocus`: it focuses while the field is being attached, and on Android typed letters could then be lost (run 51623598360; the cause is suspected, not proven). */
export function useFocusOnOpen(field: RefObject<Field | null>, open: boolean): () => void {
  const asked = useRef(false);
  useEffect(() => { if (!open) asked.current = false; }, [open]);
  return () => {
    const target = field.current;
    if (!open || asked.current || !target) return;
    asked.current = true;
    if (askKeyboard) askKeyboard(target);
    else target.focus();
  };
}
