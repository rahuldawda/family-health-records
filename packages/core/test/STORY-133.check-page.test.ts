// STORY-133: what the page that checks a report says once, and how a row of the paper fits beside what the app read.
import { describe, expect, it } from 'vitest';
import { fitStrip, hintRuns, stripOf, type Pixels } from '../src/review/index.ts';

function page(width: number, height: number, blocks: [x: number, y: number, w: number, h: number][]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y, w, h] of blocks) for (let cy = y; cy < y + h; cy++) for (let cx = x; cx < x + w; cx++) for (let c = 0; c < 3; c++) data[(cy * width + cx) * 4 + c] = 0;
  return { data, width, height };
}
describe('STORY-133 the page that checks a report', () => {
  it('STORY-133 AC34 a hint that neighbours share is said above the first of them only; a different one, or the same after another, is said again', () => {
    expect(hintRuns(['all', 'all', 'all'])).toEqual(['first', 'again', 'again']);
    expect(hintRuns(['all', 'name', 'name', null, 'name', 'all'])).toEqual(['one', 'first', 'again', null, 'one', 'one']);
    expect(hintRuns([null, null])).toEqual([null, null]); expect(hintRuns([])).toEqual([]);
  });
  it('STORY-133 AC34 a stored box that is taller than its line of print is drawn without the white, and nothing printed is left out', () => {
    const sheet = page(600, 300, [[50, 100, 150, 14], [400, 100, 30, 14]]);
    const cut = stripOf(sheet, [50 / 600, 85 / 300, 430 / 600, 130 / 300])!;
    expect(cut.y + cut.line.y).toBeLessThan(100); expect(cut.y + cut.line.y).toBeGreaterThanOrEqual(96);
    expect(cut.y + cut.line.y + cut.line.h).toBeGreaterThan(114); expect(cut.y + cut.line.y + cut.line.h).toBeLessThanOrEqual(118);
    const two = stripOf(page(600, 300, [[50, 90, 150, 14], [50, 112, 90, 14]]), [50 / 600, 85 / 300, 200 / 600, 130 / 300])!; // a name on two lines stays whole
    expect(two.y + two.line.y).toBeLessThan(90); expect(two.y + two.line.y + two.line.h).toBeGreaterThan(126);
  });
  it('STORY-133 AC34 the pieces of a row stand in one line where their letters are then large enough, and never smaller', () => {
    const cut = { w: 2000, letter: 30, pieces: [{ x: 0, w: 600 }, { x: 900, w: 100 }, { x: 1500, w: 200 }] };
    const one = fitStrip(cut, 400, 12, 15, 8);
    expect(one.k).toBe('pieces'); expect(one.letter).toBeGreaterThanOrEqual(12); expect(900 * one.scale + 16).toBeLessThanOrEqual(400); expect(one.scale).toBeLessThan(0.5);
    expect(fitStrip(cut, 360, 12, 15, 8)).toEqual(fitStrip(cut, 360, 12, 15)); // not at 12 px: onto more lines, as large as before
    expect(fitStrip({ ...cut, w: 4000 }, 900, 12, 15, 8)).toEqual({ k: 'pieces', scale: 0.5, letter: 15 });
  });
});
