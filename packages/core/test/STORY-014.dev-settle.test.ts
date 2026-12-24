// STORY-014 (design section 155): the answers wait until the picture, its buttons and the hidden-row line stand in place: two frames after the last thing that moves, and never for ever.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PICTURE_SETTLE_FALLBACK_MS, settleWhen } from '../src/review/settle.ts';

const frames: Array<() => void> = [];
const withFrames = () => { frames.length = 0; vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f)); vi.stubGlobal('cancelAnimationFrame', (i: number) => { frames[i - 1] = () => {}; }); };
const frame = () => { for (const f of frames.splice(0)) f(); };
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('STORY-014 settleWhen', () => {
  it('STORY-014 when everything is shown: done after the second frame, not before', () => {
    withFrames(); const done = vi.fn();
    settleWhen(true, done);
    frame(); expect(done).not.toHaveBeenCalled();
    frame(); expect(done).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 cancelled between the frames: never done', () => {
    withFrames(); const done = vi.fn();
    const stop = settleWhen(true, done); frame(); stop(); frame(); frame();
    expect(done).not.toHaveBeenCalled();
  });
  it('STORY-014 something that never reports does not lock the answers: done after the fallback time', () => {
    vi.useFakeTimers(); const done = vi.fn();
    settleWhen(false, done);
    vi.advanceTimersByTime(PICTURE_SETTLE_FALLBACK_MS - 1); expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(done).toHaveBeenCalledTimes(1);
  });
});
