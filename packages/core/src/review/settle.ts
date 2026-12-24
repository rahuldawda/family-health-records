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

// STORY-014 (design section 157): "Yes", "No" and "More" become usable only this long after the later of: the value coming on screen, and the picture, its buttons or the hidden-row line last changing place.
// So the second press of a double press finds them off, and a line that pushes them down does not do so under a finger already on its way. A press while they are off does nothing and is not kept.
// The number is a design judgement, not a measured value.
export const ANSWER_SETTLE_MS = 700;

/** Calls `done` once nothing has moved for the settle time: call it anew on each move, after calling off the one before. Returns the way to call it off. */
export function answersAfter(done: () => void): () => void {
  const timer = setTimeout(done, ANSWER_SETTLE_MS);
  return () => clearTimeout(timer);
}
