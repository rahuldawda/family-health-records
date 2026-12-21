// STORY-097 AC6: the watchdog's view of the heartbeats. Authenticated by x-watchdog-secret (never the job secret).
// Answers only on_time or late for the five job names.
import { hasSecret, json, methodNotAllowed, serverError, serviceClient, unauthorized } from '../_shared/http.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const HOUR_MS = 3_600_000;
const MAX_AGE_MS: Record<string, number> = {
  'keep-alive': 36 * HOUR_MS,
  backup: 36 * HOUR_MS,
  usage: 36 * HOUR_MS,
  purge: 36 * HOUR_MS,
  'restore-test': 35 * 24 * HOUR_MS,
};

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-watchdog-secret', 'WATCHDOG_SECRET'))) return unauthorized();
  if (req.method !== 'GET') return methodNotAllowed();

  let rows: { job: string; last_run_at: string }[] | null;
  try {
    const res = await serviceClient().from('job_heartbeats').select('job, last_run_at');
    if (res.error) return serverError();
    rows = res.data;
  } catch {
    return serverError();
  }

  const lastRun = new Map((rows ?? []).map((r) => [r.job, Date.parse(r.last_run_at)]));
  const now = Date.now();
  const out: Record<string, 'on_time' | 'late'> = {};
  for (const [job, maxAge] of Object.entries(MAX_AGE_MS)) {
    const at = lastRun.get(job);
    out[job] = at !== undefined && now - at <= maxAge ? 'on_time' : 'late';
  }
  return json(200, out);
}));
