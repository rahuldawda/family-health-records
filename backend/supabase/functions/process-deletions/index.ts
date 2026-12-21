// STORY-088 AC4-AC6, STORY-101 AC12: the nightly deletion job. Authenticated by x-job-secret before anything else. For each account whose request is 7 days old and each withdrawn managed profile that is
// 7 days past its withdrawal: every file is deleted in the provider recorded on its row (a presigned DELETE; a missing object counts as gone), then for an account the tombstone is written to the B2
// backups bucket under tombstones/, then the database purge runs. Answers {processed}, or 500 {error: deletion_incomplete, processed, failures, overdue}. Counts only: nothing identifying is logged or returned.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { deletionResult, processDeletions, type StoredObject } from '../_shared/deletions.ts';
import { log } from '../_shared/log.ts';
import { isProvider, link, tombstoneLink } from '../_shared/storage.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

async function rows<T>(fn: string, args?: Record<string, unknown>): Promise<T[]> {
  const r = await rpc<T[]>(fn, args);
  if (r.error || !Array.isArray(r.data)) throw new Error('rpc');
  return r.data;
}

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const outcome = await processDeletions({
      listAccountsDue: async () => (await rows<{ account_id: string }>('list_account_deletions_due')).map((r) => r.account_id),
      listProfilesDue: async () => (await rows<{ profile_id: string }>('list_profile_deletions_due')).map((r) => r.profile_id),
      objectsOfAccount: (id) => rows<StoredObject>('list_objects_for_account', { p_account: id }),
      objectsOfProfile: (id) => rows<StoredObject>('list_objects_for_profile', { p_profile: id }),
      deleteObject: async (provider, key) => {
        if (!isProvider(provider)) return false;
        const res = await fetch(await link(provider, 'DELETE', key, 60), { method: 'DELETE' });
        return res.ok || res.status === 404;
      },
      writeTombstone: async (key, body) => {
        const res = await fetch(await tombstoneLink(key, 60), { method: 'PUT', body, headers: { 'content-type': 'application/json' } });
        return res.ok;
      },
      purgeAccount: async (id) => { const r = await rpc<boolean>('purge_account', { p_account: id }); if (r.error) throw new Error('purge'); return r.data === true; },
      purgeProfile: async (id) => { const r = await rpc<boolean>('purge_profile', { p_profile: id }); if (r.error) throw new Error('purge'); return r.data === true; },
      overdue: async () => { const r = await rpc<number>('deletions_overdue'); if (r.error || typeof r.data !== 'number') throw new Error('overdue'); return r.data; },
      now: () => new Date(),
      // registered event codes and counts only (STORY-096); each call names its code as a literal, as the log rule asks
      log: (event, fields) => {
        if (event === 'deletion.done') log('deletion.done', { count: fields?.count, durationMs: fields?.durationMs });
        else if (event === 'deletion.failures') log('deletion.failures', { count: fields?.count, errorCode: 'deletion_step_failed' });
      },
    });
    const { status, body } = deletionResult(outcome);
    return json(status, body);
  } catch {
    return serverError();
  }
}));
