// Where focus returns when Back brings the person back to a list (S5-B9): the test id of the row that opened the report. Kept in memory for one navigation, never stored.
let pending: string | null = null;
export const rememberFocus = (testId: string): void => { pending = testId; };
/** Focuses the remembered element if it is on the page; true when it did. Call after the list has rendered; the memory is cleared either way. */
export function restoreFocus(): boolean {
  if (!pending) return false;
  const el = document.querySelector<HTMLElement>(`[data-testid="${pending}"]`);
  // Called once the list has rendered: if the row is not there, nothing is waiting any more (focus never moves later, unasked).
  const id = pending;
  pending = null;
  if (!el || !id) return false;
  el.focus();
  return true;
}
export const hasPendingFocus = (): boolean => pending !== null;
/** True when the remembered element belongs to a list row (its test id starts with `prefix`): the person is coming Back from a report they opened from that list. */
export const pendingFocusIs = (prefix: string): boolean => pending !== null && pending.startsWith(prefix);
