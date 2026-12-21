// Security review L9 and R13: the nightly clean-up of expired rate_limit_hits rows (older than a day), through public.purge_rate_limit_hits,
// and of the email hash on handover invites that expired unused, through public.clear_expired_handover_emails;
// and answers {"processed": <entries deleted>}. Authenticated by the x-job-secret header, like the other jobs, before the body or the
// database is touched. The answer carries a count only: never an entry, an id or a name.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const { data, error } = await rpc<number>('purge_rate_limit_hits');
    if (error || typeof data !== 'number') return serverError();
    // the same nightly step also clears the email hash of handover invites that expired unused (R13)
    const cleared = await rpc<number>('clear_expired_handover_emails');
    if (cleared.error || typeof cleared.data !== 'number') return serverError();
    return json(200, { processed: data + cleared.data });
  } catch {
    return serverError();
  }
}));
