// STORY-114: the room that is kept for the picture of a row before it is there. Made-up boxes.
import { describe, expect, it } from 'vitest';
import { cropView, pictureRoom } from '../src/index.ts';

const STEPS = [1, 1.5, 2, 3];
describe('STORY-114 the room of a row picture', () => {
  it('STORY-114 is the height of the picture on an A4 page, at the step at which it opens', () => {
    const view = cropView([0.1, 0.4, 0.8, 0.03])!;
    const high = 600 * ((view.crop.h * Math.SQRT2) / view.crop.w);
    expect(high * view.row.h).toBeGreaterThan(16); // readable at once
    expect(pictureRoom(view, 600, STEPS)).toBe(Math.round(high));
    // half as wide: the row would be too small to read, so the picture opens larger
    expect(pictureRoom(view, 300, STEPS)).toBeGreaterThan(Math.round(high / 2));
  });
  it('STORY-114 is none without a box or before the width is known', () => {
    expect([pictureRoom(null, 600, STEPS), pictureRoom(cropView([0.1, 0.4, 0.8, 0.03]), 0, STEPS)]).toEqual([0, 0]);
  });
});
