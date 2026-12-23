// STORY-069 AC2 and STORY-068: the phone learns that the person is no longer in the family it knew, and what to do about it. Platform-free: the app gives the ports.
// - Removed by the owner (or any change of group that is not an approved leave): createGroupGuard wipes what the phone stores and signs out.
// - Their own approved leave from the known group: nothing is wiped and nobody is signed out (STORY-068 AC9: the person keeps their own profile); the phone only
//   learns the new group.
// STORY-051: a 401 or 403 is first confirmed (one forced refresh, one more read), because a clock that is behind or a passing server fault must not wipe.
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
  /** Forces one session refresh: 'refused' only when the sign-in server says the session is gone; 'no_answer' for anything that is not an answer. */
  refreshSession(): Promise<'refreshed' | 'refused' | 'no_answer'>;
  /** Signs out of the group view; the app draws "You are no longer in this family". */
  signOut(): Promise<void>;
  now(): string;
}
export type GroupSyncOutcome = 'learned' | 'ok' | 'moved' | 'removed' | 'offline' | 'signed_out';

/** 401 or 403 on a read the server answered; 0 for anything else. */
const refusalStatus = (e: unknown): 401 | 403 | 0 => {
  const status = typeof e === 'object' && e !== null ? (e as { status?: unknown }).status : undefined;
  return status === 401 || status === 403 ? status : 0;
};

/** The group state; 'refused' (the guard's "left" case: a revoked session, a deleted account) only once it is confirmed; anything else is just no connection. */
async function confirmedState(ports: GroupSyncPorts): Promise<GroupState | 'refused' | 'offline'> {
  try {
    return await ports.readState();
  } catch (e) {
    if (!refusalStatus(e)) return 'offline';
  }
  const refresh = await ports.refreshSession().catch(() => 'no_answer' as const);
  if (refresh !== 'refreshed') return refresh === 'refused' ? 'refused' : 'offline';
  try {
    return await ports.readState();
  } catch (e) {
    // the sign-in server has just vouched for the session, so a 401 now is not about it; a 403 is the database saying no
    return refusalStatus(e) === 403 ? 'refused' : 'offline';
  }
}

export async function syncGroupMembership(ports: GroupSyncPorts): Promise<GroupSyncOutcome> {
  const me = await ports.accountId();
  if (!me) return 'signed_out';
  const read = await confirmedState(ports);
  if (read === 'offline') return 'offline';
  const refused = read === 'refused';
  const state: GroupState = read === 'refused' ? { groupId: null, approvedLeaves: [] } : read;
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
