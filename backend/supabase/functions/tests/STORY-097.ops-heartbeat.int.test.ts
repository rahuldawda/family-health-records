// Contract: needs `supabase start` and `supabase functions serve` (CI job `functions`).
// Env: SUPABASE_URL (default http://127.0.0.1:54321), JOB_SECRET, WATCHDOG_SECRET, SUPABASE_DB_URL.
// Every ops function is configured with verify_jwt = false (it authenticates with its own header), so no Authorization header is sent.
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const dbUrl = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const jobSecret = process.env.JOB_SECRET ?? '';
const watchdogSecret = process.env.WATCHDOG_SECRET ?? '';
const JOBS = ['keep-alive', 'backup', 'restore-test', 'usage', 'purge'];
let db: pg.Client;

const post = (body: unknown, headers: Record<string, string> = { 'x-job-secret': jobSecret }, raw?: string) =>
  fetch(`${url}/functions/v1/ops-heartbeat`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: raw ?? JSON.stringify(body) });
const rows = async () => (await db.query('select job, last_run_at from public.job_heartbeats order by job')).rows;

beforeAll(async () => {
  if (!jobSecret || !watchdogSecret) throw new Error('JOB_SECRET and WATCHDOG_SECRET must be set for contract tests');
  db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
});
afterAll(async () => { await db?.end(); });
beforeEach(async () => { await db.query('delete from public.job_heartbeats'); });

describe('STORY-097 ops-heartbeat contract', () => {
  it('STORY-097 AC4 returns 401 {"error":"unauthorized"} with no secret, a wrong secret, an empty secret, or the watchdog secret, and writes nothing', async () => {
    for (const headers of [{}, { 'x-job-secret': 'wrong' }, { 'x-job-secret': '' }, { 'x-watchdog-secret': watchdogSecret }, { 'x-job-secret': watchdogSecret }] as Record<string, string>[]) {
      const res = await post({ job: 'keep-alive' }, headers);
      expect(res.status, JSON.stringify(headers)).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
    expect(await rows()).toEqual([]);
  });

  it('STORY-097 AC4 authenticates before it looks at the body: a wrong secret with an unknown job is 401, not 400', async () => {
    const res = await post({ job: 'nope' }, { 'x-job-secret': 'wrong' });
    expect(res.status).toBe(401);
  });

  it('STORY-097 AC6 with the job secret each of the five job names returns 200 {"ok":true} and records the time', async () => {
    for (const job of JOBS) {
      const res = await post({ job });
      expect(res.status, job).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    const got = await rows();
    expect(got.map((r) => r.job).sort()).toEqual([...JOBS].sort());
    for (const r of got) expect(Date.now() - new Date(r.last_run_at).getTime()).toBeLessThan(60_000);
  });

  it('STORY-097 AC6 a second heartbeat for the same job updates the single row (upsert), it does not add one', async () => {
    await post({ job: 'backup' });
    await db.query(`update public.job_heartbeats set last_run_at = now() - interval '2 days' where job = 'backup'`);
    expect((await post({ job: 'backup' })).status).toBe(200);
    const got = await rows();
    expect(got).toHaveLength(1);
    expect(Date.now() - new Date(got[0].last_run_at).getTime()).toBeLessThan(60_000);
  });

  it('STORY-097 AC6 an unknown job name returns 400 and records nothing', async () => {
    for (const body of [{ job: 'nope' }, { job: 'Keep-Alive' }, { job: '' }, { job: 'backup ' }, {}, { job: 5 }]) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await rows()).toEqual([]);
  });

  it('STORY-097 AC6 a body that is not JSON returns 400', async () => {
    const res = await post(undefined, { 'x-job-secret': jobSecret }, '{not json');
    expect(res.status).toBe(400);
    expect(await rows()).toEqual([]);
  });

  it('STORY-097 AC6 the heartbeat answer contains only {"ok":true}: no row, no time, no job list', async () => {
    const text = await (await post({ job: 'usage' })).text();
    expect(JSON.parse(text)).toEqual({ ok: true });
  });
});
