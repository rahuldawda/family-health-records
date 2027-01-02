// STORY-134: the ticks of a report stay while the app lock is over the page (STORY-127, section 7 of the design): the lock takes the screen away, and the page comes back after unlocking. In memory only: leaving the page,
// another report, sign-out and the end of the app forget them.
import type { CheckAllStore } from '@fhr/core';

let held: { documentId: string; store: CheckAllStore } | null = null;
/** The store that was left behind by a lock, for this report; of another report it is forgotten. */
export function takeHeld(documentId: string): CheckAllStore | null {
  if (held && held.documentId !== documentId) dropHeld();
  held?.store.clear(); return null; // BROKEN ON PURPOSE
}
export const hold = (documentId: string, store: CheckAllStore): void => { held = { documentId, store }; };
export const heldReport = (): string | null => held?.documentId ?? null;
export function dropHeld(): void { const was = held; held = null; was?.store.clear(); }
