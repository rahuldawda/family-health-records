// App lock authentication (STORY-078 AC3, AC4, AC6, AC7; SR-13; THREAT_MODEL D1) over expo-local-authentication 58.0.3.
// Verified in its source (src/LocalAuthentication.types.ts, android/.../LocalAuthenticationModule.kt, 19 Dec 2026):
//  - biometricsSecurityLevel is 'weak' | 'strong' and DEFAULTS TO 'weak' on Android, so 'strong' (Class 3) must be passed explicitly;
//  - disableDeviceFallback defaults to false: the prompt then allows the strong biometric OR the device PIN/pattern/password
//    (BiometricManager.Authenticators BIOMETRIC_STRONG | DEVICE_CREDENTIAL);
//  - getEnrolledLevelAsync() returns SecurityLevel 0 NONE, 1 SECRET (screen lock set), 2 BIOMETRIC_WEAK, 3 BIOMETRIC_STRONG.
// Results map to the four outcomes core's decideLockToggle takes.
// PERMISSION: USE_BIOMETRIC is allowed (DATA_INVENTORY.md, Android permissions); USE_FINGERPRINT stays blocked in app.config.ts.

export type AuthOutcome = 'success' | 'cancelled' | 'failed' | 'unavailable';

export interface LocalAuthLike {
  getEnrolledLevelAsync(): Promise<number>;
  authenticateAsync(o: {
    promptMessage: string;
    cancelLabel?: string;
    disableDeviceFallback: boolean;
    biometricsSecurityLevel: 'strong' | 'weak';
    requireConfirmation?: boolean;
  }): Promise<{ success: true } | { success: false; error: string }>;
}

const SECRET = 1; // SecurityLevel.SECRET: a PIN, pattern or password is set

export function createDeviceAuth(la: LocalAuthLike, prompt: { message: string; cancelLabel?: string }) {
  return {
    /** True when the phone has any screen lock (PIN, pattern, password or an enrolled biometric). */
    async deviceHasScreenLock(): Promise<boolean> {
      try { return (await la.getEnrolledLevelAsync()) >= SECRET; } catch { return false; }
    },
    async authenticate(): Promise<AuthOutcome> {
      // No screen lock on the phone: report it, never skip the lock silently and never open a prompt that cannot be answered.
      if (!(await this.deviceHasScreenLock())) return 'unavailable';
      try {
        const r = await la.authenticateAsync({
          promptMessage: prompt.message,
          ...(prompt.cancelLabel ? { cancelLabel: prompt.cancelLabel } : {}),
          disableDeviceFallback: false, // device credential allowed
          biometricsSecurityLevel: 'strong', // Class 3 only; 'weak' would admit 2D face unlock
          requireConfirmation: false,
        });
        if (r.success) return 'success';
        switch (r.error) {
          case 'user_cancel': case 'app_cancel': case 'system_cancel': case 'user_fallback': return 'cancelled';
          case 'not_available': case 'not_enrolled': case 'passcode_not_set': return 'unavailable';
          default: return 'failed'; // lockout, timeout, authentication_failed, unknown...: stay locked
        }
      } catch {
        return 'failed'; // fail closed
      }
    },
  };
}
