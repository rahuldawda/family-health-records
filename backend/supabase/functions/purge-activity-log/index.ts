// STORY-070 AC10: the daily retention job. Deletes activity_log entries older than 12 months (OD-021) through public.purge_activity_log
// and answers {"processed": <entries deleted>}. Authenticated by the x-job-secret header, like the other jobs, before the body or the
// database is touched. The answer carries a count only: never an entry, an id or a name.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const { data, error } = await rpc<number>('purge_activity_log');
    if (error || typeof data !== 'number') return serverError();
    return json(200, { processed: data });
  } catch {
    return serverError();
  }
}));
