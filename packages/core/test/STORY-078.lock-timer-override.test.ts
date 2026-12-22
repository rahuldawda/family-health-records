// STORY-078 AC1 and STORY-051 (S5-B3): the lock-after-background time can be SHORTENED by the app for the E2E build, so the locked deep link of the emergency card is tested in seconds, not after 5 real minutes in every CI run.
// Module under test: packages/core/src/app-lock.ts. createAppLock({ now, enabled, backgroundMs? }): backgroundMs is a positive integer number of milliseconds STRICTLY BELOW BACKGROUND_LOCK_MS (300000): the app then locks
// after that much time in the background instead of 5 minutes. Any other value (undefined, 0, a negative number, NaN, Infinity, a text, a fraction, 300000 itself or more) is ignored: the lock never waits longer than
// 5 minutes, and an option can never make it wait longer. The default behaviour, the 5-minute rule and the Doctor Mode idle rule are the protected STORY-078.lock-timer.test.ts and do not change.
// The E2E wiring (apps/mobile/src/lock-timeout.ts) is tested in apps/mobile/test/STORY-051.lock-timeout-override.test.ts. Contract: docs/testing/s5/S5-B3.md.
import { describe, expect, it } from 'vitest';
import { BACKGROUND_LOCK_MS, createAppLock } from '../src/app-lock.ts';

function lockWith(backgroundMs?: unknown) {
  let t = 1_000_000; const lock = createAppLock({ now: () => t, enabled: true, backgroundMs } as never); lock.requestUnlock(); lock.authSucceeded();
  return { lock, advance: (ms: number) => { t += ms; } };
}
const awayFor = (a: ReturnType<typeof lockWith>, ms: number) => { a.lock.background(); a.advance(ms); a.lock.foreground(); return a.lock.snapshot().locked; };

describe('STORY-078 an app may shorten the background lock time, never lengthen it', () => {
  it('STORY-078 with backgroundMs 5000 the app locks at 5 seconds away and not at 4999', () => {
    expect(awayFor(lockWith(5000), 4999)).toBe(false); expect(awayFor(lockWith(5000), 5000)).toBe(true); expect(awayFor(lockWith(5000), 5001)).toBe(true);
  });
  it('STORY-078 with the option left out, nothing changes: still 5 minutes, to the millisecond', () => {
    expect(awayFor(lockWith(), BACKGROUND_LOCK_MS - 1)).toBe(false); expect(awayFor(lockWith(), BACKGROUND_LOCK_MS)).toBe(true);
  });
  it('STORY-078 the largest shortening is one millisecond under the default', () => {
    expect(awayFor(lockWith(BACKGROUND_LOCK_MS - 1), BACKGROUND_LOCK_MS - 2)).toBe(false); expect(awayFor(lockWith(BACKGROUND_LOCK_MS - 1), BACKGROUND_LOCK_MS - 1)).toBe(true);
  });
  it.each([0, -1, -5000, NaN, Infinity, 1.5, '5000', null, true, {}, BACKGROUND_LOCK_MS, BACKGROUND_LOCK_MS + 1, 900_000])('STORY-078 backgroundMs %j is ignored: the lock still waits the full 5 minutes', (v) => {
    expect(awayFor(lockWith(v), 10_000)).toBe(false); expect(awayFor(lockWith(v), BACKGROUND_LOCK_MS - 1)).toBe(false); expect(awayFor(lockWith(v), BACKGROUND_LOCK_MS)).toBe(true);
  });
  it('STORY-078 the other rules do not move: a cold start with the lock on is locked, a clock that went backwards locks, the lock off never locks', () => {
    expect(createAppLock({ now: () => 0, enabled: true, backgroundMs: 5000 } as never).snapshot().locked).toBe(true);
    const a = lockWith(5000); a.lock.background(); a.advance(-1); a.lock.foreground(); expect(a.lock.snapshot().locked).toBe(true);
    const off = createAppLock({ now: () => 0, enabled: false, backgroundMs: 5000 } as never); off.background(); off.foreground(); expect(off.snapshot().locked).toBe(false);
  });
});
