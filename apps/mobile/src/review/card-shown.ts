import { useSyncExternalStore } from 'react';

// Which person's count the Values to check card is showing right now (S5-A11), so that the summary does not say the same count a second time (S5-B8). One id in memory, nothing stored.
let shownFor: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const read = (): string | null => shownFor;

/** The card says so while its count is drawn, and takes it back (null) when it is not. */
export function setCardShown(personId: string | null): void {
  if (personId === shownFor) return;
  shownFor = personId;
  for (const l of [...listeners]) l();
}
/** True while the card shows this person's count. False until it does: the summary then keeps its own line. */
export const useCardShowsCount = (personId: string | null): boolean => useSyncExternalStore(subscribe, read, read) === personId && personId !== null;
