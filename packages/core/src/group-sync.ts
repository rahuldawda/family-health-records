// STORY-069 AC2 and STORY-068: the phone learns that the person is no longer in the family it knew, and what to do about it. Platform-free: the app gives the ports.
// - Removed by the owner (or any change of group that is not an approved leave): createGroupGuard wipes what the phone stores and signs out.
// - Their own approved leave from the known group: nothing is wiped and nobody is signed out (STORY-068 AC9: the person keeps their own profile); the phone only
//   learns the new group.
// The first sync after signing in has nothing to compare with, so it only records the group. Nothing here logs; a failed read is just "offline".
import { createGroupGuard } from './group-guard.ts';

/** The group this phone knows, for this account, and the moment it first saw it. Not health data: two ids and a time. */
export interface KnownGroup { accountId: string; groupId: string; since: string }
export interface GroupState { groupId: string | null; approvedLeaves: { groupId: string; decidedAt: string }[] }
export interface GroupSyncPorts {
  load(): Promise<KnownGroup | null>;
  save(k: KnownGroup): Promise<void>;
  clear(): Promise<void>;
  /** The signed-in account, or null when there is no session. */
  accountId(): Promise<string | null>;
  /** The group the server says the person belongs to now, and their approved leaves. A refused read must throw an error with `status` 401 or 403 (carried from the HTTP answer); every other error is read as offline. */
  readState(): Promise<GroupState>;
  /** Signs out of the group view; the app draws "You are no longer in this family". */
  signOut(): Promise<void>;
  now(): string;
}
export type GroupSyncOutcome = 'learned' | 'ok' | 'moved' | 'removed' | 'offline' | 'signed_out';

export async function syncGroupMembership(ports: GroupSyncPorts): Promise<GroupSyncOutcome> {
  const me = await ports.accountId();
  if (!me) return 'signed_out';
  let state: GroupState;
  let refused = false;
  try {
    state = await ports.readState();
  } catch (e) {
    // A read the server REFUSED (401 or 403: a revoked session, a deleted account) is the guard's "left" case; anything else is just no connection.
    const status = typeof e === 'object' && e !== null ? (e as { status?: unknown }).status : undefined;
    if (status !== 401 && status !== 403) return 'offline';
    refused = true;
    state = { groupId: null, approvedLeaves: [] };
  }
  let known = await ports.load();
  // Refused with nothing recorded for this account: there is nothing to compare or wipe.
  if (refused && (!known || known.accountId !== me)) return 'offline';
  // Another person on this phone, or nothing recorded yet: start again from what the server says now.
  if (!known || known.accountId !== me) {
    if (state.groupId) await ports.save({ accountId: me, groupId: state.groupId, since: ports.now() });
    return 'learned';
  }
  if (state.groupId !== null && state.groupId !== known.groupId) {
    const k = known;
    const left = state.approvedLeaves.some((l) => l.groupId === k.groupId && Date.parse(l.decidedAt) >= Date.parse(k.since));
    if (left) { known = { accountId: me, groupId: state.groupId, since: ports.now() }; await ports.save(known); return 'moved'; }
  }
  const guard = createGroupGuard({
    knownGroupId: known.groupId,
    readGroupId: async () => state.groupId,
    wipeLocal: () => ports.clear(),
    signOut: () => ports.signOut(),
  });
  return (await guard.sync()) === 'left' ? 'removed' : 'ok';
}
