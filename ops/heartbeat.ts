// Records that a scheduled job finished. Only node: built-ins; runs with `node ops/heartbeat.ts <job>`.
// STORY-097.
export const JOBS = ['keep-alive', 'backup', 'restore-test', 'usage', 'purge'] as const;

const TIMEOUT_MS = 20_000;

export async function sendHeartbeat(
  job: string,
  o: { baseUrl: string; jobSecret: string; fetch: typeof globalThis.fetch },
): Promise<{ ok: true } | { ok: false; status: number }> {
  const res = await o.fetch(`${o.baseUrl}/functions/v1/ops-heartbeat`, {
    method: 'POST',
    headers: { 'x-job-secret': o.jobSecret, 'content-type': 'application/json' },
    body: JSON.stringify({ job }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status >= 200 && res.status < 300) return { ok: true };
  return { ok: false, status: res.status };
}

async function main(): Promise<number> {
  const job = process.argv[2] ?? '';
  if (!(JOBS as readonly string[]).includes(job)) {
    process.stdout.write('error:unknown_job\n');
    return 2;
  }
  const baseUrl = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const jobSecret = process.env.JOB_SECRET ?? '';
  if (!baseUrl || !jobSecret) {
    process.stdout.write('error:config\n');
    return 1;
  }
  try {
    const r = await sendHeartbeat(job, { baseUrl, jobSecret, fetch: globalThis.fetch });
    process.stdout.write(r.ok ? 'ok\n' : 'error:heartbeat_failed\n');
    return r.ok ? 0 : 1;
  } catch {
    process.stdout.write('error:network\n');
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main();
