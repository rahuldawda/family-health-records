// FLAG_SECURE on screens that show records (STORY-078 AC5, OD-020, SR-16).
// expo-screen-capture 58.0.6 source, read 19 Dec 2026: android/.../ScreenCaptureModule.kt calls
// window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) in preventScreenCapture and window.clearFlags(FLAG_SECURE) in allowScreenCapture.
// Its JS keeps a set of keys, so this wrapper counts screens itself and passes ONE key: the flag is cleared only when the last screen leaves.
// UNVERIFIED on a device: that the thumbnail is actually blank (Maestro/adb check in e2e/mobile/STORY-078-app-lock.yaml).

export interface ScreenCaptureApi {
  preventScreenCaptureAsync(): Promise<void>;
  allowScreenCaptureAsync(): Promise<void>;
}

export interface SecureWindow {
  /** Resolves true when the window is secure. False means the screen must NOT draw records (fail closed). */
  enter(): Promise<boolean>;
  leave(): Promise<void>;
  isSecure(): boolean;
}

export function createSecureWindow(api: ScreenCaptureApi): SecureWindow {
  let count = 0;
  let secure = false;
  return {
    async enter() {
      try {
        if (!secure) await api.preventScreenCaptureAsync();
        secure = true;
        count++;
        return true;
      } catch {
        return false; // count unchanged: a failed enter() has no matching leave()
      }
    },
    async leave() {
      if (count === 0) return; // an extra leave() never goes negative
      count--;
      if (count === 0 && secure) {
        secure = false;
        try { await api.allowScreenCaptureAsync(); } catch { /* nothing to do; the flag stays on, which is the safe side */ }
      }
    },
    isSecure: () => secure,
  };
}
