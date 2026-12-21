// S5-B3, STORY-080 AC3 to AC6, security R6: what ends the offline copy, and when it starts. `start` runs before any account screen is drawn: it finishes a wipe that was left pending, compares the account kept inside
// the store with the signed-in one (a different or unreadable one wipes, nothing is read), then opens. `end` wipes everything and only then lets the next screen be drawn; a wipe that fails part-way leaves its marker, is
// swallowed, and the next screen is still drawn (the marker is finished at the next launch). Neither makes a network request.
import type { EmergencyStore, OpenState } from './emergency-store.ts';

export type EndReason = 'sign_out' | 'unauthorized' | 'deletion_requested' | 'membership_ended';

export function createOfflineSession(o: { store: Pick<EmergencyStore, 'open' | 'wipe' | 'remove'> & { generation?: () => number }; local?: { clear(): Promise<void> } }) {
  return {
    /** The generation to pass to `start`: taken when a sign-in begins, so a start that lands after a sign-out sets no account. */
    generation(): number | undefined { return o.store.generation?.(); },
    start(accountId: string, since?: number): Promise<OpenState> { return o.store.open(accountId, since); },
    async end(_reason: EndReason, next: () => void): Promise<void> {
      try { await o.store.wipe(); } catch { /* recorded as pending by the marker, never logged with the error */ }
      try { await o.local?.clear(); } catch { /* ignored for any other account anyway */ }
      next();
    },
    async profileLeft(profileId: string): Promise<void> {
      try { await o.store.remove(profileId); } catch { /* the next sync replaces the set */ }
    },
  };
}
