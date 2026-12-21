// ADR-004 decision 2.6: the nightly job that removes uploads that never finished. A document still `uploading` after 24 hours loses its object in the provider first, then its row,
// its pages, its values and its `upload` activity entry (an upload that never completed never existed for the family). Authenticated by x-job-secret before anything else.
// Answers {"processed": <rows removed>} only. Up to 200 rows a night; the rest wait for the next run. If an object cannot be deleted the row stays and is retried tomorrow
// (a provider's DELETE of a missing object succeeds, so a re-run is safe). No object key, id or hash is ever logged.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { isProvider, link } from '../_shared/storage.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const listed = await rpc<Array<{ id: string; storage_provider: string; object_key: string }>>('list_expired_uploads');
    if (listed.error || !Array.isArray(listed.data)) return serverError();
    const gone: string[] = [];
    for (const row of listed.data) {
      if (!isProvider(row.storage_provider)) continue;
      try {
        const res = await fetch(await link(row.storage_provider, 'DELETE', row.object_key, 60), { method: 'DELETE' });
        if (res.ok || res.status === 404) gone.push(row.id);
      } catch { /* the object stays, the row stays: retried tomorrow */ }
    }
    if (gone.length === 0) return json(200, { processed: 0 });
    const done = await rpc<number>('delete_expired_uploads', { p_ids: gone });
    if (done.error || typeof done.data !== 'number') return serverError();
    return json(200, { processed: done.data });
  } catch {
    return serverError();
  }
}));
