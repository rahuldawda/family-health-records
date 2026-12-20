// STORY-082: the nightly purge of documents that have been in the trash for 30 days, as pure logic with its steps injected, so the failure cases can be tested with fakes.
// No Deno global and no console here: the Edge Function wires the real calls in. Order for each document: the object in the provider first, then the database row (purge_document
// re-checks that the row is still due). A failed or thrown delete keeps the row, counts one failure and the loop goes on; each document is tried once per run (the retry is the next night).
// Nothing identifying leaves this module: log events carry an event word and the counts and codes below only, never an id, a key, a hash or an error message.

export interface DueDocument { id: string; storage_provider: string; object_key: string }

export interface PurgeDeps {
  listDue: () => Promise<DueDocument[]>;
  /** Claims the row for the purge (it can no longer be restored). False: a restore won, skip it. May throw. */
  claim: (id: string) => Promise<boolean>;
  /** True when the object is gone (a provider treats deleting a missing object as success), false when the provider refused. May throw. */
  deleteObject: (provider: string, objectKey: string) => Promise<boolean>;
  /** True when the row was purged, false when it was not due, not in the trash or already gone. May throw. */
  purge: (id: string) => Promise<boolean>;
  /** Documents in the trash more than 31 days (STORY-082 AC8). May throw. */
  overdue: () => Promise<number>;
  log: (event: string, fields?: { appVersion?: string; count?: number; durationMs?: number; errorCode?: string }) => void;
}

export interface PurgeOutcome { processed: number; failures: number; overdue: number }

export async function purgeDue(deps: PurgeDeps): Promise<PurgeOutcome> {
  const started = Date.now();
  const due = await deps.listDue(); // a list that cannot be read is the caller's error: nothing is touched
  let processed = 0;
  let failures = 0;
  for (const d of due) {
    let claimed: boolean;
    try { claimed = await deps.claim(d.id); } catch { failures++; continue; } // nothing is deleted for a document that could not be claimed
    if (!claimed) continue; // a restore won the row: neither processed nor failed, and no DELETE is sent
    let gone: boolean;
    try { gone = await deps.deleteObject(d.storage_provider, d.object_key); } catch { gone = false; }
    if (!gone) { failures++; continue; }
    try { if (await deps.purge(d.id)) processed++; else failures++; } catch { failures++; } // false after a won claim and a deleted object is a failure, not silence
  }
  let overdue: number;
  try { overdue = await deps.overdue(); if (!Number.isSafeInteger(overdue) || overdue < 0) overdue = 1; } catch { overdue = 1; } // cannot tell: not "all well"
  if (failures > 0) deps.log('purge.failures', { count: failures, errorCode: 'purge_step_failed' });
  deps.log('purge.done', { count: processed, durationMs: Date.now() - started });
  return { processed, failures, overdue };
}

/** 200 {processed} on a clean run; 500 {error:'purge_incomplete', processed, failures, overdue} otherwise, so the owner sees a red run. Whole numbers only. */
export function purgeResult(o: PurgeOutcome): { status: number; body: Record<string, number | string> } {
  if (o.failures === 0 && o.overdue === 0) return { status: 200, body: { processed: o.processed } };
  return { status: 500, body: { error: 'purge_incomplete', processed: o.processed, failures: o.failures, overdue: o.overdue } };
}
