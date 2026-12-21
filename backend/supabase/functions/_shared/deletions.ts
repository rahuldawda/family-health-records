// STORY-088 AC4-AC6 and STORY-101 AC12: the nightly deletion of accounts whose request is 7 days old and of withdrawn managed profiles, as pure logic with its steps injected, so the failure cases can be
// tested with fakes. No Deno global and no console here. Order for every subject: delete ALL its files in storage, then (accounts only) write the tombstone, then purge the database rows. Any failure keeps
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
  purgeProfile: (id: string) => Promise<boolean>;
  overdue: () => Promise<number>;
  now: () => Date;
  log: (event: string, fields?: { appVersion?: string; count?: number; durationMs?: number; errorCode?: string }) => void;
}

export interface DeletionOutcome { processed: number; failures: number; overdue: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The marker that stops a restored backup from bringing a deleted account back: the account id and the time, nothing else (STORY-088 AC6). */
export function tombstoneFor(accountId: string, at: Date): { key: string; body: string } {
  if (typeof accountId !== 'string' || !UUID.test(accountId)) throw new Error('not_a_uuid');
  return { key: `tombstones/${accountId}.json`, body: JSON.stringify({ account_id: accountId, at: at.toISOString() }) };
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
      if (!(await filesGone(await deps.objectsOfProfile(id), deps))) { failures++; continue; }
      if (await deps.purgeProfile(id)) processed++;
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
