import { useState, useSyncExternalStore } from 'react';

// Nothing on Home moves under a finger (NAVIGATION rule 11, STORY-058): what a read brings is drawn only while no finger or mouse button is down, else a press that began
// on a button below ends on something else and is lost. The end is told one task later, after the click that belongs to the press.
let down = false;
const subs = new Set<() => void>();
const tell = () => { for (const s of [...subs]) s(); };
const onDown = () => { down = true; tell(); };
const onEnd = () => { setTimeout(() => { if (down) { down = false; tell(); } }, 0); };

// for the life of the page: a press may have begun before Home was drawn
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', onDown, true);
  for (const e of ['pointerup', 'pointercancel', 'blur', 'contextmenu']) window.addEventListener(e, onEnd, true);
}
const subscribe = (cb: () => void): (() => void) => { subs.add(cb); return () => { subs.delete(cb); }; };

/** `next`, or what was drawn before while a press lasts. `mayWait` says whether the old one may stay for that moment: never the values of another person. */
export function useSteady<T>(next: T, mayWait: (drawn: T, next: T) => boolean): T {
  const pressed = useSyncExternalStore(subscribe, () => down, () => false);
  const [drawn, setDrawn] = useState(next);
  if (Object.is(drawn, next) || (pressed && mayWait(drawn, next))) return drawn;
  setDrawn(next); // React draws again at once with it
  return next;
}
