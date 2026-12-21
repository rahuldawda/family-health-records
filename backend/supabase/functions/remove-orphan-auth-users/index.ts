// STORY-091 / THREAT_MODEL S5: removes auth users that signed in with Google but never finished joining: no public.accounts row and
// created more than 24 hours ago, together with their invite claim. A member (accounts row) is never touched, with or without a
// membership. Authenticated by x-job-secret, compared in constant time before the body is read. Answers {"processed": <removed>}.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();
  try {
    const { data, error } = await rpc<number>('remove_orphan_auth_users');
    if (error || typeof data !== 'number') return serverError();
    return json(200, { processed: data });
  } catch {
    return serverError();
  }
}));
