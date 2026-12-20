// STORY-078 AC5 (OD-020, SR-16): every screen that shows records is marked secure (Android FLAG_SECURE), so the recent-apps
// thumbnail and screenshots show no record contents. The module wraps expo-screen-capture; that preventScreenCaptureAsync
// sets FLAG_SECURE on Android is UNVERIFIED here (docs.expo.dev was not reachable): the Maestro/adb check in
// e2e/mobile/STORY-078-app-lock.yaml's harness notes covers the real window flag.
import { describe, expect, it, vi } from 'vitest';
import { createSecureWindow } from '../src/secure-window.ts';

const api = (opts: { failPrevent?: boolean } = {}) => ({
  preventScreenCaptureAsync: vi.fn(async () => { if (opts.failPrevent) throw new Error('native failure'); }),
  allowScreenCaptureAsync: vi.fn(async () => {}),
});

describe('STORY-078 secure window for record screens', () => {
  it('STORY-078 AC5 the first record screen turns screen capture prevention on', async () => {
    const a = api();
    const w = createSecureWindow(a);
    expect(await w.enter()).toBe(true);
    expect(a.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
    expect(w.isSecure()).toBe(true);
  });

  it('STORY-078 AC5 two record screens at once keep it on until both have left (a screen leaving cannot expose another)', async () => {
    const a = api();
    const w = createSecureWindow(a);
    await w.enter(); await w.enter();
    await w.leave();
    expect(a.allowScreenCaptureAsync).not.toHaveBeenCalled();
    expect(w.isSecure()).toBe(true);
    await w.leave();
    expect(a.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
    expect(w.isSecure()).toBe(false);
  });

  it('STORY-078 AC5 if the window cannot be made secure enter() reports false so the screen must not draw records (fail closed)', async () => {
    const w = createSecureWindow(api({ failPrevent: true }));
    expect(await w.enter()).toBe(false);
    expect(w.isSecure()).toBe(false);
  });

  it('STORY-078 AC5 an extra leave() never makes the count negative: the next screen is still protected', async () => {
    const a = api();
    const w = createSecureWindow(a);
    await w.leave();
    expect(await w.enter()).toBe(true);
    expect(w.isSecure()).toBe(true);
  });
});
