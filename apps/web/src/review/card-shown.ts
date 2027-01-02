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

// And the other way round: whose waiting panel the summary is showing. It carries "Check them" and the count, so the card is then not drawn (Home has one of the two, never both).
let panelFor: string | null = null;
export function setWaitingPanel(personId: string | null): void {
  if (personId === panelFor) return;
  panelFor = personId;
  for (const l of [...listeners]) l();
}
const readPanel = (): string | null => panelFor;
export const useWaitingPanel = (personId: string | null): boolean => useSyncExternalStore(subscribe, readPanel, readPanel) === personId && personId !== null;

// The results of this person did not load, and Home says so: the line of the count is then silent, so the page says it once (A7 of the audit, docs/design/look/components.md section 13).
let failedFor: string | null = null;
export function setResultsFailed(personId: string | null): void {
  if (personId === failedFor) return;
  failedFor = personId;
  for (const l of [...listeners]) l();
}
const readFailed = (): string | null => failedFor;
export const useResultsFailed = (personId: string | null): boolean => useSyncExternalStore(subscribe, readFailed, readFailed) === personId && personId !== null;
