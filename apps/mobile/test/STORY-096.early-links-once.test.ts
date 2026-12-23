// STORY-096 / STORY-067 (S5-B5): the early-link keeper hands a link over once, and keeps nothing that AppRoot itself saw, so a retry after the error screen does not replay it.
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-linking', () => ({ addEventListener: () => ({ remove: () => {} }), getLinkingURL: () => null, clearInitialURL: () => {}, getInitialURL: async () => null }));
const { createEarlyLinks } = await import('../src/early-links.ts');

describe('STORY-096 early links are delivered once', () => {
  it('STORY-096 a link before AppRoot listens is taken once', () => {
    const e = createEarlyLinks();
    e.onEvent('https://x.test/join#t=a');
    const first = vi.fn(); e.subscribe(first)();
    const again = vi.fn(); e.subscribe(again);
    expect(first.mock.calls).toEqual([['https://x.test/join#t=a', 'event']]);
    expect(again).not.toHaveBeenCalled();
  });
  it('STORY-096 a link AppRoot saw while listening is not kept: a remount after the error screen does not replay it', () => {
    const e = createEarlyLinks();
    const first = vi.fn(); const off = e.subscribe(first);
    e.onEvent('fhr-e2e://crash');          // handled by AppRoot
    off();                                 // the error screen replaces AppRoot
    const remount = vi.fn(); e.subscribe(remount);
    expect(first).toHaveBeenCalledTimes(1);
    expect(remount).not.toHaveBeenCalled();
  });
  it('STORY-096 a link that arrives while the error screen is up is kept for the remount, once', () => {
    const e = createEarlyLinks();
    e.subscribe(vi.fn())();
    e.onEvent('https://x.test/join#t=b');
    const remount = vi.fn(); e.subscribe(remount)();
    const third = vi.fn(); e.subscribe(third);
    expect(remount.mock.calls).toEqual([['https://x.test/join#t=b', 'event']]);
    expect(third).not.toHaveBeenCalled();
  });
});
