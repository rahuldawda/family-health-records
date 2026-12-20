// STORY-069 AC2: a phone whose person was removed from the family is told on its next sync, wipes what it stores and signs out of the group view.
// Platform-free: the caller supplies the four ports. After a removal (or an approved leave, STORY-068) the person owns a NEW group, so "removed" means
// that the group the server names is not the one this phone knew. The encrypted offline cache wipe itself is STORY-080 AC5.
// Nothing here logs or rethrows: a failed read or wipe carries tokens or ids in its message, and none of that is kept.

export type GroupSyncResult = 'ok' | 'left' | 'offline';

export interface GroupGuardOptions {
  /** The group this phone was signed in to. */
  knownGroupId: string;
  /** The group the server now says the signed-in person belongs to (null for none). Throws when there is no connection. */
  readGroupId: () => Promise<string | null>;
  /** Wipes everything the app stores for the group view. */
  wipeLocal: () => Promise<void>;
  signOut: () => Promise<void>;
}

export interface GroupGuard {
  sync(): Promise<GroupSyncResult>;
}

export function createGroupGuard(options: GroupGuardOptions): GroupGuard {
  let left = false;
  return {
    async sync() {
      if (left) return 'left';
      let current: string | null;
      try {
        current = await options.readGroupId();
      } catch {
        return 'offline';
      }
      if (current === options.knownGroupId) return 'ok';
      left = true;
      // the sign-out must happen even when the wipe fails: a failed wipe never leaves a signed-in removed member
      try { await options.wipeLocal(); } catch { /* the error is dropped on purpose */ }
      try { await options.signOut(); } catch { /* dropped on purpose, as above */ }
      return 'left';
    },
  };
}
