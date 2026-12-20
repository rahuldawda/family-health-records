// Nightly maintenance: calls the four purge Edge Functions in order, each with the job secret.
// A failure does not stop the others. Only node: built-ins. STORY-082 (wiring; the real purge is slice 4).
// `node ops/purge.ts` runs the four; `node ops/purge.ts activity-log` runs the slice 3 retention job (STORY-070 AC10) as its own
// workflow step, so a failure in one group never hides the other. `node ops/purge.ts rate-limit` runs purge-rate-limit-hits (security L9) the same way.
export const PURGE_FUNCTIONS = ['purge-trash', 'expire-uploads', 'process-deletions', 'remove-orphan-auth-users'] as const;
export const ACTIVITY_LOG_PURGE_FUNCTIONS = ['purge-activity-log'] as const;
export const RATE_LIMIT_PURGE_FUNCTIONS = ['purge-rate-limit-hits'] as const;

export interface PurgeResult {
  ok: boolean;
  failures: number;
  results: { name: string; status: number | null; processed: number | null }[];
}

type PurgeOptions = { baseUrl: string; jobSecret: string; fetch: typeof globalThis.fetch };

export const runPurge = (o: PurgeOptions): Promise<PurgeResult> => callAll(PURGE_FUNCTIONS, o);
export const runActivityLogPurge = (o: PurgeOptions): Promise<PurgeResult> => callAll(ACTIVITY_LOG_PURGE_FUNCTIONS, o);
export const runRateLimitPurge = (o: PurgeOptions): Promise<PurgeResult> => callAll(RATE_LIMIT_PURGE_FUNCTIONS, o);

async function callAll(names: readonly string[], o: PurgeOptions): Promise<PurgeResult> {
  const results: PurgeResult['results'] = [];
  let failures = 0;
  for (const name of names) {
    let status: number | null = null;
    let processed: number | null = null;
    try {
      const res = await o.fetch(`${o.baseUrl}/functions/v1/${name}`, {
        method: 'POST',
        headers: { 'x-job-secret': o.jobSecret, 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(120_000),
      });
      status = res.status;
      if (res.status === 200) {
        const body = (await res.json()) as { processed?: unknown } | null;
        if (body && typeof body.processed === 'number') processed = body.processed;
      }
    } catch {
      // network error, timeout or unparsable body: counted below
    }
    if (status !== 200 || processed === null) failures += 1;
    results.push({ name, status, processed });
  }
  return { ok: failures === 0, failures, results };
}

async function main(): Promise<number> {
  const baseUrl = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const jobSecret = process.env.JOB_SECRET ?? '';
  if (!baseUrl || !jobSecret) {
    process.stdout.write('error:config\n');
    return 1;
  }
  const run = process.argv[2] === 'activity-log' ? runActivityLogPurge : process.argv[2] === 'rate-limit' ? runRateLimitPurge : runPurge;
  const r = await run({ baseUrl, jobSecret, fetch: globalThis.fetch });
  process.stdout.write(r.ok ? 'ok\n' : `error:purge_failed:${r.failures}\n`);
  return r.ok ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
