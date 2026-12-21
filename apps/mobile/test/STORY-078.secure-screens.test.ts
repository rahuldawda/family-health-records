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
  it('STORY-078 AC5 records, the family screens and the lock screen are secure; sign-in, invite, consent and the policy are not', () => {
    // slice 3: the age-gate waiting screen, FS-1 About you, More, Family (with its sub-screens) and Activity show family data or personal details
    // the nine screens of slices 1 to 3 stay secure; the set may grow (slices 4 to 6 add names) and its closed counterpart, the list of screens that are NOT secure, is in STORY-078.secure-screens-slices-5-6.test.ts
    for (const s of ['aboutYou', 'activity', 'family', 'gate', 'home', 'lock', 'more', 'settings', 'settingsPrivacy'] as ScreenName[]) expect(SECURE_SCREENS.has(s), s).toBe(true);
    for (const s of ['boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining'] as ScreenName[]) expect(SECURE_SCREENS.has(s), s).toBe(false);
  });

  it('STORY-078 AC5 / STORY-100 the slice 3 screens are secure by their own names, with no mapping needed: each one keeps the window secure', async () => {
    for (const s of ['gate', 'aboutYou', 'more', 'family', 'activity'] as ScreenName[]) {
      const { api, sec } = make();
      expect(await sec.show('signin')).toBe(true);
      expect(api.preventScreenCaptureAsync).not.toHaveBeenCalled();
      expect(await sec.show(s)).toBe(true);
      expect(api.preventScreenCaptureAsync, s).toHaveBeenCalledTimes(1);
      expect(await sec.show('signin')).toBe(true);
      expect(api.allowScreenCaptureAsync, s).toHaveBeenCalledTimes(1);
    }
  });

  it('STORY-078 AC5 / STORY-100 the flag is set once while a person goes About you, Home, More, Family, Activity and back, and cleared once on leaving', async () => {
    const { api, sec } = make();
    for (const s of ['signin', 'gate', 'aboutYou', 'home', 'more', 'family', 'more', 'activity', 'more', 'home', 'signin'] as ScreenName[]) await sec.show(s);
    expect(api.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
    expect(api.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
  });

  it('STORY-078 AC5 / STORY-100 if the window cannot be made secure, FS-1 and the family screens are told so (fail closed): nothing about the person is drawn', async () => {
    for (const s of ['gate', 'aboutYou', 'more', 'family', 'activity'] as ScreenName[]) expect(await make(true).sec.show(s), s).toBe(false);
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
