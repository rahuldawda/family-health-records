// STORY-088 AC4-AC6, STORY-101 AC12, STORY-098 AC8: the nightly deletion of accounts whose request is 7 days old, of withdrawn managed profiles and of unfinished under-18 refusals, as pure logic with its
// steps injected, so the failure cases can be tested with fakes. No Deno global and no console here. Order: an account: ALL its files in storage, then the tombstone, then the database rows. A profile: the
// claim (the undo ends there), the tombstone, the files, the rows. A refusal (claimed when it was given): the tombstone, the rows. Any failure keeps
// the subject for the next run and counts as one failure; the other subjects go on; each subject is tried once per run. The overdue count is read last. Nothing identifying leaves this module:
// log events carry an event word and counts and codes only, never an id, a key or an error message.

export interface StoredObject { storage_provider: string; object_key: string }

export interface DeletionDeps {
  listAccountsDue: () => Promise<string[]>;
  listProfilesDue: () => Promise<string[]>;
  objectsOfAccount: (id: string) => Promise<StoredObject[]>;
  objectsOfProfile: (id: string) => Promise<StoredObject[]>;
  /** True when the object is gone (a missing object counts as gone), false when the provider refused. May throw. */
  deleteObject: (provider: string, key: string) => Promise<boolean>;
  /** True when the tombstone is stored. May throw. */
  writeTombstone: (key: string, body: string) => Promise<boolean>;
  purgeAccount: (id: string) => Promise<boolean>;
  /** True when the profile is (now) claimed for deletion: from then on the withdrawal cannot be undone. */
  claimProfile: (id: string) => Promise<boolean>;
  listRefusalsDue: () => Promise<string[]>;
  completeRefusal: (id: string) => Promise<boolean>;
  purgeProfile: (id: string) => Promise<boolean>;
  overdue: () => Promise<number>;
  now: () => Date;
  log: (event: string, fields?: { appVersion?: string; count?: number; durationMs?: number; errorCode?: string }) => void;
}

export interface DeletionOutcome { processed: number; failures: number; overdue: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type MarkerKind = 'account' | 'profile' | 'refused';

/**
 * The marker that stops a restored backup from bringing a deleted person back: an id and the time, nothing else (STORY-088 AC6, STORY-098 AC8).
 * Keys: tombstones/<account id>.json, tombstones/profile-<profile id>.json, tombstones/refused-<account id>.json.
 */
export function tombstoneFor(id: string, at: Date, kind: MarkerKind = 'account'): { key: string; body: string } {
  if (typeof id !== 'string' || !UUID.test(id)) throw new Error('not_a_uuid');
  return {
    key: `tombstones/${kind === 'account' ? '' : `${kind}-`}${id}.json`,
    body: JSON.stringify({ ...(kind === 'profile' ? { profile_id: id } : { account_id: id }), at: at.toISOString() }),
  };
}

async function filesGone(objects: StoredObject[], deps: DeletionDeps): Promise<boolean> {
  let all = true;
  for (const o of objects) {
    let ok: boolean;
    try { ok = await deps.deleteObject(o.storage_provider, o.object_key); } catch { ok = false; }
    if (!ok) all = false; // the files after a failing one are still tried: a re-run has less to do
  }
  return all;
}

export async function processDeletions(deps: DeletionDeps): Promise<DeletionOutcome> {
  const started = Date.now();
  const accounts = await deps.listAccountsDue(); // a list that cannot be read is the caller's error: nothing is touched
  const profiles = await deps.listProfilesDue();
  const refusals = await deps.listRefusalsDue();
  let processed = 0;
  let failures = 0;
  for (const id of accounts) {
    try {
      if (!(await filesGone(await deps.objectsOfAccount(id), deps))) { failures++; continue; }
      const t = tombstoneFor(id, deps.now());
      if (!(await deps.writeTombstone(t.key, t.body))) { failures++; continue; } // no tombstone, no purge: a restore could bring the account back
      if (await deps.purgeAccount(id)) processed++;
    } catch { failures++; }
  }
  for (const id of profiles) {
    try {
      if (!(await deps.claimProfile(id))) continue; // undone in the meantime
      const t = tombstoneFor(id, deps.now(), 'profile'); // written again on every try, so it is never older than a dump that still holds the person
      if (!(await deps.writeTombstone(t.key, t.body))) { failures++; continue; }
      if (!(await filesGone(await deps.objectsOfProfile(id), deps))) { failures++; continue; }
      if (await deps.purgeProfile(id)) processed++;
    } catch { failures++; }
  }
  for (const id of refusals) {
    try {
      const t = tombstoneFor(id, deps.now(), 'refused');
      if (!(await deps.writeTombstone(t.key, t.body))) { failures++; continue; }
      if (await deps.completeRefusal(id)) processed++;
    } catch { failures++; }
  }
  let overdue: number;
  try { overdue = await deps.overdue(); if (!Number.isSafeInteger(overdue) || overdue < 0) overdue = 1; } catch { overdue = 1; } // cannot tell: not "all well"
  if (failures > 0) deps.log('deletion.failures', { count: failures, errorCode: 'deletion_step_failed' });
  deps.log('deletion.done', { count: processed, durationMs: Date.now() - started });
  return { processed, failures, overdue };
}

/** 200 {processed} on a clean run; 500 {error:'deletion_incomplete', processed, failures, overdue} otherwise, so the owner sees a red run. Whole numbers only. */
export function deletionResult(o: DeletionOutcome): { status: number; body: Record<string, number | string> } {
  if (o.failures === 0 && o.overdue === 0) return { status: 200, body: { processed: o.processed } };
  return { status: 500, body: { error: 'deletion_incomplete', processed: o.processed, failures: o.failures, overdue: o.overdue } };
}
