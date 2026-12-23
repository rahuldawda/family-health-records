// Where focus returns when Back brings the person back to a list (S5-B9): the test id of the row that opened the report. Kept in memory for one navigation, never stored.
// It is used only when the person comes Back (the Back button or the browser's): leaving a report by the navigation bar drops it, so the list is read again and focus starts at the top.
let pending: string | null = null;
let returning = false;
export const rememberFocus = (testId: string): void => { pending = testId; returning = false; };
/** The person pressed Back (or the browser's Back or Forward) from the report. */
export const markReturning = (): void => { if (pending !== null) returning = true; };
/** A report screen opened: only a Back taken from it may set the flag again. */
export const clearReturning = (): void => { returning = false; };
if (typeof window !== 'undefined') window.addEventListener('popstate', markReturning);
/** Focuses the remembered element if the person came Back and it is on the page; true when it did. Call after the list has rendered; the memory is cleared either way. */
export function restoreFocus(): boolean {
  if (pending === null) return false;
  const id = pending;
  const back = returning;
  pending = null;
  returning = false;
  const el = back ? document.querySelector<HTMLElement>(`[data-testid="${id}"]`) : null;
  if (!el) return false;
  el.focus();
  return true;
}
export const hasPendingFocus = (): boolean => pending !== null;
/** True when the person is coming Back from a report they opened from a list row whose test id starts with `prefix`. */
export const pendingFocusIs = (prefix: string): boolean => returning && pending !== null && pending.startsWith(prefix);
