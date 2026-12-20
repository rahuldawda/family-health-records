// Security review L9: the nightly clean-up of expired rate_limit_hits rows (older than a day), through public.purge_rate_limit_hits
// and answers {"processed": <entries deleted>}. Authenticated by the x-job-secret header, like the other jobs, before the body or the
// database is touched. The answer carries a count only: never an entry, an id or a name.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';

Deno.serve(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const { data, error } = await rpc<number>('purge_rate_limit_hits');
    if (error || typeof data !== 'number') return serverError();
    return json(200, { processed: data });
  } catch {
    return serverError();
  }
});
