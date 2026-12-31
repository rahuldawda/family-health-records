// A dialog that ignores Escape for a while (it is saving), or that takes one step back with it. Chrome asks a dialog only so many times: when Escape, or Android's Back, comes again and nothing was
// pressed in between, it closes the dialog without a way to stop it (seen in Chromium 159 on the third Escape). The page would then go on with a dialog nobody can see, and its button would open nothing.
import type { KeyboardEvent, SyntheticEvent } from 'react';

/** `onClose` of the dialog: closed by the browser alone while it is still wanted, so it is shown again. A dialog the page took away is not in the document any more. */
export function stayOpen(e: SyntheticEvent<HTMLDialogElement>): void {
  const d = e.currentTarget;
  if (e.target === d && d.isConnected && !d.open) d.showModal();
}

/** `onKeyDown` while Escape is off: the browser does not hear of it, so the dialog does not blink. */
export function keepEscape(e: KeyboardEvent): void {
  if (e.key === 'Escape') e.preventDefault();
}
