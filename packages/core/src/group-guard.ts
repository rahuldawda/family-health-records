// STORY-069 AC2: a phone whose person was removed from the family is told on its next sync, wipes what it stores and signs out of the group view.
// Platform-free: the caller supplies the four ports. After a removal (or an approved leave, STORY-068) the person owns a NEW group, so "removed" means
// that the group the server names is not the one this phone knew. The encrypted offline cache wipe itself is STORY-080 AC5.
// Nothing here logs or rethrows: a failed read or wipe carries tokens or ids in its message, and none of that is kept.

export type GroupSyncResult = 'ok' | 'left' | 'offline';

export interface GroupGuardOptions {
  /** The group this phone was signed in to. */
  knownGroupId: string;
  /**
   * The group the server now says the signed-in person belongs to (null for none). Throws when there is no connection. A read the server REFUSED
   * (a revoked session, a deleted account) must throw an error with `status` 401 or 403, which the guard treats as "left" (THREAT_MODEL 6.6, D11).
   */
  readGroupId: () => Promise<string | null>;
  /** Wipes everything the app stores for the group view. */
  wipeLocal: () => Promise<void>;
  signOut: () => Promise<void>;
}

export interface GroupGuard {
  sync(): Promise<GroupSyncResult>;
}

/** True for an error that says the server refused the session: an object with a numeric `status` of 401 or 403. Nothing else about it is read. */
function isRefusal(e: unknown): boolean {
  const status = typeof e === 'object' && e !== null ? (e as { status?: unknown }).status : undefined;
  return status === 401 || status === 403;
}

export function createGroupGuard(options: GroupGuardOptions): GroupGuard {
  let left = false;
  // overlapping syncs (app resume plus a pull-to-refresh) share one run, so the wipe and the sign-out happen once
  let running: Promise<GroupSyncResult> | null = null;

  async function run(): Promise<GroupSyncResult> {
    let current: string | null;
    try {
      current = await options.readGroupId();
    } catch (e) {
      if (!isRefusal(e)) return 'offline';
      current = null;
    }
    if (current === options.knownGroupId) return 'ok';
    left = true;
    // the sign-out must happen even when the wipe fails: a failed wipe never leaves a signed-in removed member
    try { await options.wipeLocal(); } catch { /* the error is dropped on purpose */ }
    try { await options.signOut(); } catch { /* dropped on purpose, as above */ }
    return 'left';
  }

  return {
    sync() {
      if (left) return Promise.resolve('left');
      running ??= run().finally(() => { running = null; });
      return running;
    },
  };
}
