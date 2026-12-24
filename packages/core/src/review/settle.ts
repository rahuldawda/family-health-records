// STORY-014 (design section 155): the answers become usable only when nothing above them is still on its way. The picture, its buttons and the hidden-row line are "shown" when the image has loaded and been
// laid out (or has failed); two frames later that is on the screen. No delay is guessed. The fallback is only for a picture element that never reports either way, so the answers are never locked.
export const PICTURE_SETTLE_FALLBACK_MS = 1000;

type Frames = { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (id: number) => void };

/** Calls `done` after the next two frames when `shown`, else after the fallback time. Returns the way to call it off. */
export function settleWhen(shown: boolean, done: () => void): () => void {
  const { requestAnimationFrame: frame, cancelAnimationFrame: drop } = globalThis as unknown as Frames;
  if (!shown || !frame) {
    const timer = setTimeout(done, shown ? 0 : PICTURE_SETTLE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }
  let id = frame(() => { id = frame(done); });
  return () => drop?.(id);
}
