// STORY-096 / STORY-067 (S5-B5): the early-link keeper hands a link over once, and keeps nothing that AppRoot itself saw, so a retry after the error screen does not replay it.
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-linking', () => ({ addEventListener: () => ({ remove: () => {} }) }));
const { createEarlyLinks } = await import('../src/early-links.ts');

describe('STORY-096 early links are delivered once', () => {
  it('STORY-096 a link before AppRoot listens is taken once', () => {
    const e = createEarlyLinks();
    e.onUrl('https://x.test/join#t=a');
    expect(e.take()).toBe('https://x.test/join#t=a');
    expect(e.take()).toBeNull();
  });
  it('STORY-096 a link AppRoot saw while listening is not kept: a remount after the error screen does not replay it', () => {
    const e = createEarlyLinks();
    expect(e.take()).toBeNull(); e.setListening(true);
    e.onUrl('fhr-e2e://crash');            // handled by AppRoot's own listener
    e.setListening(false);                 // the error screen replaces AppRoot
    expect(e.take()).toBeNull();           // the remount finds nothing
  });
  it('STORY-096 a link that arrives while the error screen is up is kept for the remount, once', () => {
    const e = createEarlyLinks();
    e.setListening(true); e.setListening(false);
    e.onUrl('https://x.test/join#t=b');
    expect(e.take()).toBe('https://x.test/join#t=b');
    expect(e.take()).toBeNull();
  });
});
