// FLAG_SECURE on screens that show records (STORY-078 AC5, OD-020, SR-16).
// The platform call is our own Kotlin module (modules/fhr-secure-window: window.addFlags / clearFlags(FLAG_SECURE) on the UI thread), wired in
// services.ts. expo-screen-capture was dropped: it registers a screenshot observer that needs android.permission.DETECT_SCREEN_CAPTURE and the
// app died at startup without it (CI run 50537945013). This wrapper counts screens, so the flag is cleared only when the last one leaves.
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
