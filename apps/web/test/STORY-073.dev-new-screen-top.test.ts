// STORY-073 (design review, 23 Dec 2026): a new screen opens at its top (the Home tab opened part-way down from a scrolled Trends page).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigate } from '../src/router.ts';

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
