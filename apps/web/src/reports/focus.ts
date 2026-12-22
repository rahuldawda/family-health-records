// Where focus returns when Back brings the person back to a list (S5-B9): the test id of the row that opened the report. Kept in memory for one navigation, never stored.
let pending: string | null = null;
export const rememberFocus = (testId: string): void => { pending = testId; };
/** Focuses the remembered element if it is on the page; true when it did. Call after the list has rendered. */
export function restoreFocus(): boolean {
  if (!pending) return false;
  const el = document.querySelector<HTMLElement>(`[data-testid="${pending}"]`);
  if (!el) return false;
  pending = null;
  el.focus();
  return true;
}
export const hasPendingFocus = (): boolean => pending !== null;
