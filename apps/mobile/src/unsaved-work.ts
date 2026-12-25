// STORY-067: "a screen here holds work that would be lost if another screen replaced it". The screen that holds it says so for as long as it does, and leaving the screen takes it back by itself,
// so no list of screen names can fall behind. A tapped invite link waits while anything is held. Memory only, a count: nothing about the work is kept here.
import { useEffect } from 'react';

let holders = 0;
const listeners = new Set<() => void>();
const change = (by: number) => { holders += by; for (const l of [...listeners]) l(); };

export const unsavedWork = {
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  held: () => holders > 0,
};
/** Holds until the returned function is called. */
export function holdUnsaved(): () => void {
  let on = true; change(1);
  return () => { if (on) { on = false; change(-1); } };
}
/** For a screen: holds while `active`, and never longer than the screen is there. */
export function useUnsavedWork(active: boolean): void {
  useEffect(() => (active ? holdUnsaved() : undefined), [active]);
}
