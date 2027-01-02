// STORY-073 (design review, 23 Dec 2026): a new screen opens at its top (the Home tab opened part-way down from a scrolled Trends page).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepPlaceOnBack, navigate } from '../src/router.ts';

const browser = () => {
  const calls: string[] = [];
  const location = { pathname: '/trends' };
  const go = (name: string) => (_: unknown, __: string, path: string) => { calls.push(name); location.pathname = path; };
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { pushState: go('push'), replaceState: go('replace') });
  vi.stubGlobal('window', { scrollTo: () => calls.push('top'), dispatchEvent: () => calls.push('render') });
  return calls;
};
afterEach(() => vi.unstubAllGlobals());

describe('STORY-073 a new screen opens at its top', () => {
  it('STORY-073 scrolls after the history entry is added (Back keeps the old place) and before the screen is drawn', () => {
    const calls = browser();
    navigate('/');
    expect(calls).toEqual(['push', 'top', 'render']);
  });
  it('STORY-073 leaves the place alone when the address is replaced or does not change', () => {
    const calls = browser();
    navigate('/reports', true);
    navigate('/reports');
    expect(calls).not.toContain('top');
  });
});

/** A page whose height, clock and frames the test controls. */
const page = (state: unknown, restoration = 'auto') => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const on = new Map<string, () => void>();
  const w = { y: 0, height: 500, frame: null as (() => void) | null, moves: 0 };
  const location = { pathname: '/trends' };
  vi.stubGlobal('location', location);
  const history = { state, scrollRestoration: restoration, replaceState: (s: unknown) => { history.state = s; } };
  vi.stubGlobal('history', history);
  vi.stubGlobal('document', { documentElement: { get scrollHeight() { return w.height; } }, body: {} });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => { w.frame = f; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { w.frame = null; });
  let changed = () => {};
  vi.stubGlobal('MutationObserver', class { constructor(f: () => void) { changed = f; } observe() {} disconnect() { changed = () => {}; } });
  vi.stubGlobal('window', {
    innerHeight: 500, get scrollY() { return w.y; }, addEventListener: (e: string, f: () => void) => { on.set(e, f); }, removeEventListener: (e: string) => { on.delete(e); },
    scrollTo: (_: number, y: number) => { w.y = Math.min(y, w.height - 500); w.moves += 1; },
  });
  keepPlaceOnBack();
  const frames = (ms: number) => { for (let t = 0; t < ms; t += 16) { vi.advanceTimersByTime(16); const f = w.frame; w.frame = null; f?.(); } };
  /** The page is drawn with another height: the browser moves it up when it is short, and the watch on changes hears of it. */
  const drawn = (height: number) => { w.height = height; w.y = Math.min(w.y, height - 500); changed(); };
  return { w, location, history, frames, drawn, fire: (e: string) => on.get(e)?.() };
};
afterEach(() => vi.useRealTimers());

describe('STORY-073 Back returns to the place in a screen that loads first', () => {
  it('STORY-073 the place is kept with the screen that is left, next to that entry\'s own state', () => {
    const kept: unknown[] = [];
    vi.stubGlobal('location', { pathname: '/trends' });
    vi.stubGlobal('history', { state: { fhrTrends: 1 }, pushState: () => {}, replaceState: (s: unknown, _: string, path?: string) => { kept.push([s, path]); } });
    vi.stubGlobal('window', { scrollY: 200, scrollTo: () => {}, dispatchEvent: () => {} });
    navigate('/');
    expect(kept).toEqual([[{ fhrTrends: 1, fhrPlace: 200 }, undefined]]);
  });
  it('STORY-073 waits while the page is short, then goes to the place', () => {
    const p = page({ fhrPlace: 200 });
    p.fire('popstate'); p.frames(500);
    expect(p.w.moves).toBe(0);
    p.w.height = 900; p.frames(50);
    expect(p.w.y).toBe(200);
    p.frames(2000);
    expect([p.w.moves, p.w.frame]).toEqual([1, null]);
  });
  it('STORY-073 a page drawn at once that shrinks to "Loading..." and grows again still ends at the place', () => {
    const p = page({ fhrPlace: 200 });
    p.w.height = 900; p.fire('popstate'); p.frames(50);
    p.w.height = 525; p.w.y = 25; p.frames(300);
    p.w.height = 900; p.frames(50);
    expect(p.w.y).toBe(200);
  });
  it('STORY-073 short and tall again between two frames: no frame sees it, and the place comes back', () => {
    const p = page({ fhrPlace: 200 });
    p.w.height = 900; p.fire('popstate'); p.frames(50);
    p.drawn(571); expect(p.w.y).toBe(71); p.drawn(900); p.frames(50);
    expect(p.w.y).toBe(200);
  });
  it('STORY-073 "Loading..." once more after the first second: the place comes back', () => {
    const p = page({ fhrPlace: 200 });
    p.w.height = 900; p.fire('popstate'); p.frames(2000);
    expect(p.w.frame).toBeNull();
    p.drawn(571); p.frames(300); p.drawn(900); p.frames(50);
    expect(p.w.y).toBe(200);
  });
  it('STORY-073 the browser puts a tall page higher up right after it was placed: the place comes back; a place further down stays', () => {
    const p = page({ fhrPlace: 200 });
    p.w.height = 900; p.fire('popstate'); p.frames(50);
    p.w.y = 71; p.frames(50);
    expect(p.w.y).toBe(200);
    p.w.y = 300; p.frames(500);
    expect(p.w.y).toBe(300);
  });
  it.each(['click', 'pointerdown'])('STORY-073 once the person has pressed, a page that gets short and tall again is left where it is (%s)', (e) => {
    const p = page({ fhrPlace: 200 });
    p.w.height = 900; p.fire('popstate'); p.frames(50); p.fire(e);
    p.drawn(571); p.frames(50); p.drawn(900); p.frames(500);
    expect(p.w.y).toBe(71);
  });
  it('STORY-073 a kept place is used once, so an older place never beats a newer one; the rest of the entry stays', () => {
    const p = page({ fhrTrends: 1, fhrPlace: 200 });
    p.w.height = 900; p.fire('popstate'); p.frames(2000);
    expect(p.history.state).toEqual({ fhrTrends: 1 });
    p.w.y = 380; p.fire('popstate'); p.frames(2000); // back again from a step that kept no place: the browser's own place stands
    expect([p.w.y, p.w.moves]).toEqual([380, 1]);
  });
  it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])('STORY-073 never moves the page after the person has used it (%s)', (e) => {
    const p = page({ fhrPlace: 200 });
    p.fire('popstate'); p.frames(50); p.fire(e);
    p.w.height = 900; p.frames(500);
    expect(p.w.moves).toBe(0);
  });
  it('STORY-073 stops on another screen, after 12 s, without a kept place, and where a screen sets its own place', () => {
    const other = page({ fhrPlace: 200 }); other.fire('popstate'); other.frames(50); other.location.pathname = '/'; other.w.height = 900; other.frames(100);
    const late = page({ fhrPlace: 200 }); late.fire('popstate'); late.frames(12_100); late.w.height = 900; late.frames(100);
    const none = page(null); none.w.height = 900; none.fire('popstate'); none.frames(100);
    const own = page({ fhrPlace: 200 }, 'manual'); own.w.height = 900; own.fire('popstate'); own.frames(100);
    expect([other, late, none, own].map((x) => x.w.moves)).toEqual([0, 0, 0, 0]);
  });
});
