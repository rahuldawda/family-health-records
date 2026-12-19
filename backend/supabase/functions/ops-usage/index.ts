// STORY-099 AC6: database size for the daily usage job. Authenticated by x-job-secret.
// Answers exactly {"db_bytes": <integer>}. Routing and object-store usage arrive in slice 4.
import { hasSecret, json, methodNotAllowed, serverError, serviceClient, unauthorized } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();

  try {
    const { data, error } = await serviceClient().rpc('db_size_bytes');
    const bytes = Number(data);
    if (error || !Number.isSafeInteger(bytes) || bytes <= 0) return serverError();
    return json(200, { db_bytes: bytes });
  } catch {
    return serverError();
  }
});
