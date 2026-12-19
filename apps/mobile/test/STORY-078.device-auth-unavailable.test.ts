// STORY-078 N2: 'unavailable' makes the lock screen offer "Sign in again with Google", so it is returned only when the phone reports
// no screen lock (level 0, from a query that succeeded). Every error or doubt keeps the app locked ('failed').
import { describe, expect, it, vi } from 'vitest';
import { createDeviceAuth, type LocalAuthLike } from '../src/device-auth.ts';

type Auth = Awaited<ReturnType<LocalAuthLike['authenticateAsync']>>;
const p = { message: 'Unlock' };
/** levels: the successive answers of getEnrolledLevelAsync ('throw' rejects); the last one repeats. */
const la = (auth: Auth, ...levels: (number | 'throw')[]) => {
  let i = 0;
  return {
    getEnrolledLevelAsync: vi.fn(async () => {
      const l = levels[Math.min(i++, levels.length - 1)]!;
      if (l === 'throw') throw new Error('x');
      return l;
    }),
    authenticateAsync: vi.fn(async (..._a: unknown[]) => auth),
  };
};

describe('STORY-078 N2 unavailable only when the phone has no screen lock', () => {
  it('STORY-078 N2 a failing level query is failed, never unavailable, and shows no prompt', async () => {
    const a = la({ success: true }, 'throw');
    expect(await createDeviceAuth(a, p).authenticate()).toBe('failed');
    expect(a.authenticateAsync).not.toHaveBeenCalled();
  });
  it('STORY-078 N2 level 0 before the prompt is unavailable and shows no prompt', async () => {
    const a = la({ success: true }, 0);
    expect(await createDeviceAuth(a, p).authenticate()).toBe('unavailable');
    expect(a.authenticateAsync).not.toHaveBeenCalled();
  });
  it.each(['not_enrolled', 'not_available', 'passcode_not_set'])('STORY-078 N2 prompt %s while a lock exists (level 2) is failed', async (error) => {
    expect(await createDeviceAuth(la({ success: false, error }, 2), p).authenticate()).toBe('failed');
  });
  it('STORY-078 N2 prompt not_enrolled and the level is then 0 is unavailable', async () => {
    expect(await createDeviceAuth(la({ success: false, error: 'not_enrolled' }, 1, 0), p).authenticate()).toBe('unavailable');
  });
  it('STORY-078 N2 prompt not_enrolled and the second level query throws is failed', async () => {
    expect(await createDeviceAuth(la({ success: false, error: 'not_enrolled' }, 1, 'throw'), p).authenticate()).toBe('failed');
  });
  it('STORY-078 N2 screenLockState and deviceHasScreenLock: only a successful non-zero level is a lock', async () => {
    const d = (l: number | 'throw') => createDeviceAuth(la({ success: true }, l), p);
    expect(await d(0).screenLockState()).toBe('none');
    expect(await d(1).screenLockState()).toBe('present');
    expect(await d(3).screenLockState()).toBe('present');
    expect(await d('throw').screenLockState()).toBe('unknown');
    expect(await d('throw').deviceHasScreenLock()).toBe(false);
    expect(await d(2).deviceHasScreenLock()).toBe(true);
    expect(await d(0).deviceHasScreenLock()).toBe(false);
  });
});
