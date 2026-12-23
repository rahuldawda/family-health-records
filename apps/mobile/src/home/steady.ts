import { useEffect, useState, useSyncExternalStore } from 'react';
import type { GestureResponderEvent } from 'react-native';

// Nothing on Home moves under a finger (NAVIGATION rule 11, STORY-120 AC8): what a read brings is drawn only while no finger is down, else a press that began on a button below
// ends on something else. The page's root view reports the touches (`touches`); the end is told one task later, after the press that belongs to it. A scroll that takes the touch over cancels it.
let down = false;
const subs = new Set<() => void>();
const set = (v: boolean) => { if (down !== v) { down = v; for (const s of [...subs]) s(); } };
let timer: ReturnType<typeof setTimeout> | undefined;
const end = () => { clearTimeout(timer); timer = setTimeout(() => set(false), 0); };

/** Spread on the root view of a page that must hold still: React Native hands a view the touches of everything inside it. */
export const touches = {
  onTouchStart: () => { clearTimeout(timer); set(true); },
  onTouchEnd: (e: GestureResponderEvent) => { if (!e?.nativeEvent?.touches?.length) end(); },
  onTouchCancel: end,
};
const subscribe = (cb: () => void): (() => void) => { subs.add(cb); return () => { subs.delete(cb); }; };

/** A page that goes away during a press never hears of its end: for the page that carries `touches`. */
export function useReleaseOnLeave(): void { useEffect(() => () => { clearTimeout(timer); set(false); }, []); }

/** `next`, or what was drawn before while a press lasts. `mayWait` says whether the old one may stay for that moment: never the values of another person. */
export function useSteady<T>(next: T, mayWait: (drawn: T, next: T) => boolean): T {
  const pressed = useSyncExternalStore(subscribe, () => down, () => false);
  const [drawn, setDrawn] = useState(next);
  if (Object.is(drawn, next) || (pressed && mayWait(drawn, next))) return drawn;
  setDrawn(next); // React draws again at once with it
  return next;
}
