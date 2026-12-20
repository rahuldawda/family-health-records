// STORY-078 AC6 and AC7 (decision logic). The platform adapter supplies deviceHasScreenLock and authenticate().
// Which platform calls back them (BiometricPrompt, expo-local-authentication) is UNVERIFIED here: see SLICE2_ACCEPTANCE.md section 9.
import { describe, expect, it, vi } from 'vitest';
import { decideLockToggle } from '../src/lock-settings.ts';

const auth = (r: 'success' | 'cancelled' | 'failed' | 'unavailable') => vi.fn(async () => r);

describe('STORY-078 turning app lock on and off in settings', () => {
  it('STORY-078 AC6 with no screen lock on the phone, turning it on is refused with the explanation and a way to system settings', async () => {
    const authenticate = auth('success');
    expect(await decideLockToggle({ current: false, wantOn: true, deviceHasScreenLock: false, authenticate })).toEqual({ enabled: false, explain: 'needs_screen_lock' });
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('STORY-078 AC6 with a screen lock on the phone, turning it on works without asking again', async () => {
    const authenticate = auth('success');
    expect(await decideLockToggle({ current: false, wantOn: true, deviceHasScreenLock: true, authenticate })).toEqual({ enabled: true, explain: null });
  });

  it('STORY-078 AC7 turning it off asks first and only a success turns it off', async () => {
    const authenticate = auth('success');
    expect(await decideLockToggle({ current: true, wantOn: false, deviceHasScreenLock: true, authenticate })).toEqual({ enabled: false, explain: null });
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it.each(['cancelled', 'failed', 'unavailable'] as const)('STORY-078 AC7 a %s prompt leaves app lock on', async (r) => {
    expect(await decideLockToggle({ current: true, wantOn: false, deviceHasScreenLock: true, authenticate: auth(r) })).toEqual({ enabled: true, explain: null });
  });

  it('STORY-078 AC7 turning it off when it is already off asks for nothing', async () => {
    const authenticate = auth('success');
    expect(await decideLockToggle({ current: false, wantOn: false, deviceHasScreenLock: false, authenticate })).toEqual({ enabled: false, explain: null });
    expect(authenticate).not.toHaveBeenCalled();
  });
});
