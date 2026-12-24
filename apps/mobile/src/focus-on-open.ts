import { useEffect, useRef, type RefObject } from 'react';

/** For a text field that opens ready to type: give the returned function to its `onLayout`, and it asks for the focus once per opening (`open` going false ends an opening). A later layout never takes the focus back.
 * Never `autoFocus`: it focuses while the field is being attached, and on Android typed letters could then be lost (run 51623598360; the cause is suspected, not proven). */
export function useFocusOnOpen(field: RefObject<{ focus: () => void } | null>, open: boolean): () => void {
  const asked = useRef(false);
  useEffect(() => { if (!open) asked.current = false; }, [open]);
  return () => {
    if (!open || asked.current) return;
    asked.current = true;
    field.current?.focus();
  };
}
