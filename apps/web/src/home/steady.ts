import { useState, useSyncExternalStore } from 'react';

// Nothing on Home moves under a finger (NAVIGATION rule 11, STORY-058): what a read brings is drawn only while no finger or mouse button is down, else a press that began
// on a button below ends on something else and is lost. The end is told one task later, after the click that belongs to the press. After a touch or a pen the click
// comes later than that, so the end waits for the click itself, or for TAP_MS when a press gives none (a long press).
const TAP_MS = 100;
let down = false;
let awaitsClick = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const tell = () => { for (const s of [...subs]) s(); };
const endIn = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => { awaitsClick = false; if (down) { down = false; tell(); } }, ms); };
const onDown = () => { clearTimeout(timer); awaitsClick = false; down = true; tell(); };
const onUp = (e: Event) => {
  const type = (e as PointerEvent).pointerType;
  awaitsClick = type === 'touch' || type === 'pen';
  endIn(awaitsClick ? TAP_MS : 0);
};
const onClick = () => { if (awaitsClick) { awaitsClick = false; endIn(0); } };
const onEnd = () => { awaitsClick = false; endIn(0); };
// only the window losing focus: a tap also takes the focus from the element that had it, before its click
const onBlur = (e: Event) => { if (e.target === window) onEnd(); };

// for the life of the page: a press may have begun before Home was drawn
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('click', onClick, true);
  window.addEventListener('blur', onBlur, true);
  for (const e of ['pointercancel', 'contextmenu']) window.addEventListener(e, onEnd, true);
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
