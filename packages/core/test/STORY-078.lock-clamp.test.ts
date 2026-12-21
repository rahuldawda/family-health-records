import { describe, expect, it } from 'vitest';
import { BACKGROUND_LOCK_MS, createAppLock } from '../src/app-lock.ts';

/** away for `ms` in the background, then back: is the app locked? (the lock starts unlocked after a cold unlock) */
function lockedAfter(ms: number, backgroundMs: unknown): boolean {
  let t = 1_000_000;
  const lock = createAppLock({ now: () => t, enabled: true, backgroundMs: backgroundMs as number });
  // a cold start with the lock on is locked; unlock through the platform prompt
  lock.requestUnlock(); lock.authSucceeded();
  lock.background(); t += ms; lock.foreground();
  return lock.snapshot().locked;
}
describe('STORY-078 the background lock time can only be shortened', () => {
  it('STORY-078 a longer, infinite, NaN, negative, zero, fractional or non-number option still locks at 5 minutes', () => {
    for (const v of [600_000, Infinity, NaN, -1, 0, 1.5, '5000', null]) {
      expect(lockedAfter(BACKGROUND_LOCK_MS - 1, v), `${String(v)} before 5 min`).toBe(false);
      expect(lockedAfter(BACKGROUND_LOCK_MS, v), `${String(v)} at 5 min`).toBe(true);
    }
  });
  it('STORY-078 a shorter positive integer shortens it', () => { expect(lockedAfter(5000, 5000)).toBe(true); expect(lockedAfter(4999, 5000)).toBe(false); });
});
