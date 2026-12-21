// STORY-097 AC6: records that a scheduled job ran. Authenticated by x-job-secret, checked before the body is read.
import { badRequest, hasSecret, json, methodNotAllowed, serverError, serviceClient, unauthorized } from '../_shared/http.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const JOBS = new Set(['keep-alive', 'backup', 'restore-test', 'usage', 'purge']);

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();

  let job: unknown;
  try {
    job = (await req.json())?.job;
  } catch {
    return badRequest();
  }
  if (typeof job !== 'string' || !JOBS.has(job)) return badRequest();

  try {
    const { error } = await serviceClient()
      .from('job_heartbeats')
      .upsert({ job, last_run_at: new Date().toISOString() }, { onConflict: 'job' });
    if (error) return serverError();
  } catch {
    return serverError();
  }
  return json(200, { ok: true });
}));
