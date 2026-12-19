// Decision for the app lock switch in Settings (STORY-078 AC6, AC7). The platform adapter supplies deviceHasScreenLock and
// authenticate(); this function only decides.
export type AuthResult = 'success' | 'cancelled' | 'failed' | 'unavailable';
export interface LockToggleInput {
  current: boolean;
  wantOn: boolean;
  deviceHasScreenLock: boolean;
  authenticate: () => Promise<AuthResult>;
}
export interface LockToggleResult { enabled: boolean; explain: 'needs_screen_lock' | null }

export async function decideLockToggle(i: LockToggleInput): Promise<LockToggleResult> {
  if (i.wantOn) {
    if (i.current) return { enabled: true, explain: null };
    if (!i.deviceHasScreenLock) return { enabled: false, explain: 'needs_screen_lock' };
    return { enabled: true, explain: null };
  }
  if (!i.current) return { enabled: false, explain: null };
  // Turning the lock off needs the device credential first; only a success turns it off.
  const r = await i.authenticate();
  return { enabled: r !== 'success', explain: null };
}
