// Integration: local Supabase + served Edge Functions. Env: SUPABASE_URL, JOB_SECRET, WATCHDOG_SECRET, SUPABASE_DB_URL.
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const dbUrl = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const jobSecret = process.env.JOB_SECRET ?? '';
const watchdogSecret = process.env.WATCHDOG_SECRET ?? '';
const JOBS = ['keep-alive', 'backup', 'restore-test', 'usage', 'purge'] as const;
let db: pg.Client;

const status = (headers: Record<string, string> = { 'x-watchdog-secret': watchdogSecret }) =>
  fetch(`${url}/functions/v1/ops-status`, { method: 'GET', headers });
const heartbeat = (job: string) =>
  fetch(`${url}/functions/v1/ops-heartbeat`, { method: 'POST', headers: { 'x-job-secret': jobSecret, 'content-type': 'application/json' }, body: JSON.stringify({ job }) });
const setAge = (job: string, interval: string) =>
  db.query(`insert into public.job_heartbeats (job, last_run_at) values ($1, now() - $2::interval)
            on conflict (job) do update set last_run_at = excluded.last_run_at`, [job, interval]);

beforeAll(async () => {
  if (!jobSecret || !watchdogSecret) throw new Error('JOB_SECRET and WATCHDOG_SECRET must be set for integration tests');
  db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
});
afterAll(async () => { await db?.end(); });
beforeEach(async () => { await db.query('delete from public.job_heartbeats'); });

describe('STORY-097 ops-status (watchdog view of heartbeats)', () => {
  it('STORY-097 AC6 returns 401 {"error":"unauthorized"} without the watchdog secret, with the wrong one, and with the job secret', async () => {
    for (const headers of [{}, { 'x-watchdog-secret': 'wrong' }, { 'x-watchdog-secret': '' }, { 'x-job-secret': jobSecret }] as Record<string, string>[]) {
      const res = await status(headers);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
  });

  it('STORY-097 AC6 with no heartbeat ever recorded every job is "late"', async () => {
    const res = await status();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ 'keep-alive': 'late', backup: 'late', 'restore-test': 'late', usage: 'late', purge: 'late' });
  });

  it('STORY-097 AC6 a heartbeat sent through ops-heartbeat makes that job (and only that job) "on_time"', async () => {
    expect((await heartbeat('backup')).status).toBe(200);
    const body = await (await status()).json() as Record<string, string>;
    expect(body).toEqual({ 'keep-alive': 'late', backup: 'on_time', 'restore-test': 'late', usage: 'late', purge: 'late' });
  });

  it('STORY-097 AC6 daily jobs are on_time at 35 h and late at 37 h', async () => {
    for (const job of ['keep-alive', 'backup', 'usage', 'purge']) await setAge(job, '35 hours');
    await setAge('restore-test', '1 day');
    let body = await (await status()).json() as Record<string, string>;
    for (const job of ['keep-alive', 'backup', 'usage', 'purge']) expect(body[job], job).toBe('on_time');
    for (const job of ['keep-alive', 'backup', 'usage', 'purge']) await setAge(job, '37 hours');
    body = await (await status()).json() as Record<string, string>;
    for (const job of ['keep-alive', 'backup', 'usage', 'purge']) expect(body[job], job).toBe('late');
  });

  it('STORY-097 AC6 restore-test is on_time at 34 days and late at 36 days', async () => {
    await setAge('restore-test', '34 days');
    expect((await (await status()).json() as Record<string, string>)['restore-test']).toBe('on_time');
    await setAge('restore-test', '36 days');
    expect((await (await status()).json() as Record<string, string>)['restore-test']).toBe('late');
  });

  it('STORY-097 AC6 answers only the five job names mapped to "on_time" or "late" and nothing else', async () => {
    for (const job of JOBS) await setAge(job, '1 hour');
    const body = await (await status()).json() as Record<string, string>;
    expect(Object.keys(body).sort()).toEqual([...JOBS].sort());
    for (const v of Object.values(body)) expect(['on_time', 'late']).toContain(v);
  });
});
