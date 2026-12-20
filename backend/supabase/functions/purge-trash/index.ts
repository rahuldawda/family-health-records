// STORY-082 AC1-AC8: the nightly purge. Authenticated by x-job-secret before anything else. Lists documents that have been in the trash for 30 days, deletes each object in the provider
// recorded on its row (a presigned DELETE, ADR-004's one code path; a missing object counts as gone), then purges the row (public.purge_document re-checks that it is due) and answers
// {processed}, or 500 {error: purge_incomplete, processed, failures, overdue} when a step failed or a document is still overdue. Counts only: no id, key, name or error text is
// logged or returned.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { purgeDue, purgeResult, type DueDocument } from '../_shared/purge.ts';
import { isProvider, link } from '../_shared/storage.ts';

Deno.serve(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const outcome = await purgeDue({
      listDue: async () => {
        const r = await rpc<DueDocument[]>('list_documents_due_for_purge');
        if (r.error || !Array.isArray(r.data)) throw new Error('list');
        return r.data;
      },
      deleteObject: async (provider, key) => {
        if (!isProvider(provider)) return false;
        const res = await fetch(await link(provider, 'DELETE', key, 60), { method: 'DELETE' });
        return res.ok || res.status === 404;
      },
      purge: async (id) => {
        const r = await rpc<boolean>('purge_document', { p_document_id: id });
        if (r.error) throw new Error('purge');
        return r.data === true;
      },
      overdue: async () => {
        const r = await rpc<number>('trash_overdue_count');
        if (r.error || typeof r.data !== 'number') throw new Error('overdue');
        return r.data;
      },
      // a fixed event word and counts only (STORY-096); the Edge runtime keeps stdout in its own log
      log: (event, fields) => { console.log(JSON.stringify({ event, ...fields })); },
    });
    const { status, body } = purgeResult(outcome);
    return json(status, body);
  } catch {
    return serverError();
  }
});
