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

/** What the settings screen explains after a toggle: no screen lock on the phone, or the phone could not confirm the person. A cancel is silent. */
export type LockExplain = 'needs_screen_lock' | 'not_confirmed' | null;

/**
 * decideLockToggle plus the reason a turn-off did not happen: `unavailable` (the phone has no screen lock now) and `failed` (the check
 * did not work) are told to the person; `cancelled` stays silent. The decision itself is decideLockToggle's.
 */
export async function decideLockToggleWithReason(i: LockToggleInput): Promise<{ enabled: boolean; explain: LockExplain }> {
  let last: AuthResult | null = null;
  const r = await decideLockToggle({ ...i, authenticate: async () => { last = await i.authenticate(); return last; } });
  if (r.explain === null && r.enabled && !i.wantOn) {
    if (last === 'unavailable') return { enabled: true, explain: 'needs_screen_lock' };
    if (last === 'failed') return { enabled: true, explain: 'not_confirmed' };
  }
  return r;
}
