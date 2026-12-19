// STORY-078 AC3, AC4, AC6: the app lock asks for a strong biometric or the device credential, and every failure leaves the app locked.
import { describe, expect, it, vi } from 'vitest';
import { createDeviceAuth, type LocalAuthLike } from '../src/device-auth.ts';

const la = (r: Awaited<ReturnType<LocalAuthLike['authenticateAsync']>> | 'throw', level = 3) => ({
  getEnrolledLevelAsync: vi.fn(async () => level),
  authenticateAsync: vi.fn(async (..._a: unknown[]) => { if (r === 'throw') throw new Error('x'); return r; }),
});
const p = { message: 'Unlock' };

describe('STORY-078 device authentication', () => {
  it('STORY-078 AC3 asks for Class 3 biometrics with the device credential allowed', async () => {
    const a = la({ success: true });
    expect(await createDeviceAuth(a, p).authenticate()).toBe('success');
    expect(a.authenticateAsync.mock.calls[0]![0]).toMatchObject({ biometricsSecurityLevel: 'strong', disableDeviceFallback: false });
  });
  it('STORY-078 AC4 cancel, lockout, failure and a thrown error never succeed', async () => {
    expect(await createDeviceAuth(la({ success: false, error: 'user_cancel' }), p).authenticate()).toBe('cancelled');
    expect(await createDeviceAuth(la({ success: false, error: 'lockout' }), p).authenticate()).toBe('failed');
    expect(await createDeviceAuth(la({ success: false, error: 'not_available' }, 0), p).authenticate()).toBe('unavailable');
    expect(await createDeviceAuth(la({ success: false, error: 'not_available' }, 3), p).authenticate()).toBe('failed');
    expect(await createDeviceAuth(la('throw'), p).authenticate()).toBe('failed');
  });
  it('STORY-078 AC6 a phone with no screen lock is reported, an error reads as no lock', async () => {
    expect(await createDeviceAuth(la({ success: true }, 0), p).deviceHasScreenLock()).toBe(false);
    expect(await createDeviceAuth(la({ success: true }, 1), p).deviceHasScreenLock()).toBe(true);
    const bad = la({ success: true }); bad.getEnrolledLevelAsync.mockRejectedValue(new Error('x'));
    expect(await createDeviceAuth(bad, p).deviceHasScreenLock()).toBe(false);
  });
  it('STORY-078 AC6 with no screen lock authenticate() is unavailable and shows no prompt', async () => {
    const a = la({ success: true }, 0);
    expect(await createDeviceAuth(a, p).authenticate()).toBe('unavailable');
    expect(a.authenticateAsync).not.toHaveBeenCalled();
  });
});
