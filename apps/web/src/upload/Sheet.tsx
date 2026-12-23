import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A native modal dialog for the sheets of UP-7 (type, people, Calm date). Tab stays inside, Escape closes it, and closing returns focus to the control that opened it (`returnTo`, a test id) unless
 * the caller moves focus somewhere else itself afterwards. `firstFocus` is the test id of the control that takes focus when it opens (else the first control).
 */
export function Sheet({ testId, labelledBy, onClose, returnTo, skipReturn, firstFocus, children }: { testId: string; labelledBy: string; onClose: () => void; returnTo: string; /** Returns true when the caller moves focus itself after closing. */ skipReturn?: () => boolean; firstFocus?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [back] = useState(returnTo); // where it was opened from, as it was when it opened
  const skip = skipReturn;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    const first = (firstFocus ? d.querySelector<HTMLElement>(`[data-testid="${firstFocus}"]`) : null) ?? d.querySelector<HTMLElement>('button, input, [tabindex]');
    first?.focus();
    return () => {
      if (d.open) d.close();
      if (skip?.()) return;
      // at once, not a frame later: WebKit does not give focus back to the opener on close, and a check made right after the sheet is gone must already find it there
      document.querySelector<HTMLElement>(`[data-testid="${back}"]`)?.focus();
    };
  }, [firstFocus, back, skip]);
  return (
    <dialog ref={ref} className="upload-dialog upload-sheet" data-testid={testId} aria-labelledby={labelledBy} onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}
