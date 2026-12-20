// Contract for the database-size half of the daily usage job (STORY-099 AC6). Routing contract tests wait for slice 4.
// Needs `supabase start` and `supabase functions serve`. Env: SUPABASE_URL, JOB_SECRET, WATCHDOG_SECRET.
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const jobSecret = process.env.JOB_SECRET ?? '';
const watchdogSecret = process.env.WATCHDOG_SECRET ?? '';

beforeAll(() => {
  if (!jobSecret || !watchdogSecret) throw new Error('JOB_SECRET and WATCHDOG_SECRET must be set for contract tests');
});

const post = (headers: Record<string, string>) => fetch(`${url}/functions/v1/ops-usage`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });

describe('STORY-099 ops-usage contract', () => {
  it('STORY-099 AC6 POST with the job secret returns 200 and {"db_bytes": <positive integer>} with the documents totals beside it (slice 4)', async () => {
    const res = await post({ 'x-job-secret': jobSecret });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { db_bytes?: unknown };
    expect(Object.keys(body).sort()).toEqual(['b2_docs_bytes', 'db_bytes', 'r2_bytes']);
    expect(Number.isInteger(body.db_bytes)).toBe(true);
    expect(body.db_bytes).toBeGreaterThan(0);
  });

  it('STORY-099 AC6 the size is plausible for a fresh local database (above 1 MB, below 0.5 GB)', async () => {
    const { db_bytes } = (await (await post({ 'x-job-secret': jobSecret })).json()) as { db_bytes: number };
    expect(db_bytes).toBeGreaterThan(1_000_000);
    expect(db_bytes).toBeLessThan(500_000_000);
  });

  it('STORY-099 AC6 returns 401 {"error":"unauthorized"} without the job secret, with a wrong one, or with the watchdog secret', async () => {
    for (const headers of [{}, { 'x-job-secret': 'wrong' }, { 'x-watchdog-secret': watchdogSecret }] as Record<string, string>[]) {
      const res = await post(headers);
      expect(res.status, JSON.stringify(headers)).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
  });
});
