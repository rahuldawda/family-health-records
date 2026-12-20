import { useEffect, useRef, type ReactNode } from 'react';

/**
 * A native modal dialog (`showModal`): Tab stays inside, the page behind is inert, Escape asks to cancel. First focus is the control with `autoFocus` (Cancel).
 * When it closes, focus goes back to the element with test id `returnFocusTo` if it is still there, else to the page title, so focus is never lost.
 */
export function ModalDialog({ labelledBy, onCancel, returnFocusTo, children }: { labelledBy: string; onCancel: () => void; returnFocusTo?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const first = useRef(returnFocusTo); // the target as it was when the dialog opened
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const back = first.current;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
      const target = back ? document.querySelector<HTMLElement>(`[data-testid="${back}"]`) : null;
      (target ?? document.querySelector<HTMLElement>('h1'))?.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="dialog-native" role="alertdialog" aria-labelledby={labelledBy} onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      {children}
    </dialog>
  );
}
