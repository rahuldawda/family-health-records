// STORY-133: a screen that is opened past its list (the emergency card from Home) takes its mark for Back with it, and only when the person really goes there; and the words with "/" that stay in one piece. Made-up words.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backPast, navigatePast, setLeaveHold } from '../src/router.ts';
import { wholeUnits } from '../src/Units.tsx';

/** As much of a browser's history as the router uses. */
function browser() {
  const entries: { path: string; state: unknown }[] = [{ path: '/values-to-check/report/a', state: null }];
  const location = { get pathname() { return entries.at(-1)!.path; } };
  const history = {
    get state() { return entries.at(-1)!.state; }, pushState: (state: unknown, _t: string, path: string) => { entries.push({ path, state }); },
    replaceState: (state: unknown, _t: string, path?: string) => { entries[entries.length - 1] = { path: path || location.pathname, state }; }, back: vi.fn(() => { entries.pop(); }),
  };
  vi.stubGlobal('location', location); vi.stubGlobal('history', history); vi.stubGlobal('window', { dispatchEvent: () => true, scrollTo: () => {}, scrollY: 0 });
  return { entries, history };
}
describe('STORY-133 AC12 the emergency card past the list of people', () => {
  let b: ReturnType<typeof browser>;
  beforeEach(() => { b = browser(); });
  afterEach(() => { setLeaveHold(null); vi.unstubAllGlobals(); });
  it('STORY-133 AC12 Back from a screen opened this way goes to the page before', () => {
    navigatePast('/emergency/p1');
    expect(b.entries.map((e) => e.path)).toEqual(['/values-to-check/report/a', '/emergency/p1']); expect(backPast()).toBe(true); expect(b.history.back).toHaveBeenCalledTimes(1);
  });
  it('STORY-133 AC12 a page with unsaved ticks holds the move: it stays and gets no mark; "Leave" goes on, and the new page has it', () => {
    let go: (() => void) | null = null;
    setLeaveHold((on) => { go = on; return true; });
    navigatePast('/emergency/p1');
    expect(b.entries).toEqual([{ path: '/values-to-check/report/a', state: null }]);
    expect(backPast()).toBe(false); expect(b.history.back).not.toHaveBeenCalled();
    setLeaveHold(null); go!();
    expect(b.entries.at(-1)!.path).toBe('/emergency/p1'); expect(backPast()).toBe(true);
  });
});
describe('STORY-133 a word with "/" in one piece', () => {
  it.each([
    ['212 mg/dL', '212 <span class="unit-whole">mg/dL</span>'], ['mg/dL', '<span class="unit-whole">mg/dL</span>'], ['no slash', 'no slash'], ['A/G  ratio 1.2', '<span class="unit-whole">A/G</span>  ratio 1.2'],
    ['90 mL/min/1.73 m2', '90 <span class="unit-whole">mL/<wbr/>min/<wbr/>1.73</span> m2'], [' 5 /uL and 3 g/dL ', ' 5 <span class="unit-whole">/uL</span> and 3 <span class="unit-whole">g/dL</span> '],
  ])('STORY-133 "%s"', (text, html) => { expect(renderToStaticMarkup(<>{wholeUnits(text)}</>)).toBe(html); });
});
