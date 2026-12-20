// STORY-078 AC5 (screen level): the window flag is set once while any records or lock screen is shown, cleared when the last leaves,
// never set on sign-in, invite or consent screens, and a failed enter() means the screen must not draw. Written by react-developer.
import { describe, expect, it, vi } from 'vitest';
import { createSecureWindow } from '../src/secure-window.ts';
import { createScreenSecurity, SECURE_SCREENS, type ScreenName } from '../src/secure-screens.ts';

function make(fail = false) {
  const api = { preventScreenCaptureAsync: vi.fn(async () => { if (fail) throw new Error('x'); }), allowScreenCaptureAsync: vi.fn(async () => {}) };
  return { api, sec: createScreenSecurity(createSecureWindow(api)) };
}

describe('STORY-078 AC5 FLAG_SECURE per screen', () => {
  it('STORY-078 AC5 records and the lock screen are secure; sign-in, invite, consent and the policy are not', () => {
    expect([...SECURE_SCREENS].sort()).toEqual(['home', 'lock', 'settings', 'settingsPrivacy']);
  });

  it('STORY-078 AC5 moving between secure screens sets the flag once and clears it once, after the last one', async () => {
    const { api, sec } = make();
    for (const s of ['signin', 'home', 'settings', 'settingsPrivacy', 'settings', 'home', 'signin'] as ScreenName[]) await sec.show(s);
    expect(api.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
    expect(api.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
  });

  it('STORY-078 AC5 the lock screen is secure and the flag stays while lock and Home alternate', async () => {
    const { api, sec } = make();
    for (const s of ['lock', 'home', 'lock', 'home'] as ScreenName[]) await sec.show(s);
    expect(api.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
    expect(api.allowScreenCaptureAsync).not.toHaveBeenCalled();
  });

  it('STORY-078 AC5 consent and invite screens never touch the window', async () => {
    const { api, sec } = make();
    for (const s of ['signin', 'invite', 'consent', 'joining', 'problem'] as ScreenName[]) await sec.show(s);
    expect(api.preventScreenCaptureAsync).not.toHaveBeenCalled();
  });

  it('STORY-078 AC5 if the window cannot be made secure the secure screen is told so (fail closed)', async () => {
    const { sec } = make(true);
    expect(await sec.show('home')).toBe(false);
    expect(await sec.show('signin')).toBe(true);
  });
});
