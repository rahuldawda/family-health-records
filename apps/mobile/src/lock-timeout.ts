// STORY-051 R7.2 and STORY-078 (S5-B3, E2E build only): the app lock waits 5 seconds instead of 5 minutes in the background, so a flow can prove "locked" in seconds. The value reaches the lock only through
// `backgroundLockMs(process.env.EXPO_PUBLIC_E2E_STANDIN)` where the lock is made; for any other flag it is undefined (the 5-minute default), and createAppLock ignores a value that is not shorter than that default.
export const E2E_BACKGROUND_LOCK_MS = 5000;

export function backgroundLockMs(flag: string | undefined): number | undefined {
  return flag === '1' ? E2E_BACKGROUND_LOCK_MS : undefined;
}
