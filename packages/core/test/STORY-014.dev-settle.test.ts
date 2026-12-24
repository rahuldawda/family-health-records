// STORY-014 (design section 155): the answers wait until the picture, its buttons and the hidden-row line stand in place: two frames after the last thing that moves, and never for ever.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_SETTLE_MS, PICTURE_SETTLE_FALLBACK_MS, answersAfter, settleWhen } from '../src/review/settle.ts';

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

describe('STORY-014 answersAfter (design section 157)', () => {
  it('STORY-014 the answers are usable 700 ms after the last move: a new move starts the time again', () => {
    vi.useFakeTimers(); const done = vi.fn();
    expect(ANSWER_SETTLE_MS).toBe(700);
    const first = answersAfter(done);
    vi.advanceTimersByTime(ANSWER_SETTLE_MS - 1); first(); answersAfter(done);
    vi.advanceTimersByTime(ANSWER_SETTLE_MS - 1); expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(done).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 a picture that never reports: the fallback second, then the settle time, never longer', () => {
    vi.useFakeTimers(); const done = vi.fn();
    settleWhen(false, () => answersAfter(done));
    vi.advanceTimersByTime(PICTURE_SETTLE_FALLBACK_MS + ANSWER_SETTLE_MS - 1); expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(done).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 called off (the screen is left): never done, and no timer stays', () => {
    vi.useFakeTimers(); const done = vi.fn();
    answersAfter(done)();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(ANSWER_SETTLE_MS * 2); expect(done).not.toHaveBeenCalled();
  });
});
