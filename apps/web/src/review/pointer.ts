// Whether the person moved the pointer onto something, or the page moved under a pointer that stood still. A browser tells both as "the mouse came in".

interface Place { clientX: number; clientY: number }
let last: Place | null = null;
let moved = false;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // before any element hears of it: where the pointer was, and whether this event is a move
  const see = (e: Event): void => { const { clientX, clientY } = e as MouseEvent; moved = !last || last.clientX !== clientX || last.clientY !== clientY; last = { clientX, clientY }; };
  for (const name of ['mousemove', 'mousedown', 'mouseup', 'click']) window.addEventListener(name, see, { capture: true, passive: true });
}
/** For `mouseenter`, which comes before the move that caused it: false when the pointer is where it was. */
export const cameByMove = (e: Place): boolean => !last || last.clientX !== e.clientX || last.clientY !== e.clientY;
/** For `mousemove`: a browser sends one for a page that moved too, with the old place in it. */
export const isMove = (): boolean => moved;
