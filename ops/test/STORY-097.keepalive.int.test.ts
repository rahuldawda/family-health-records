// Integration: needs `supabase start` and `supabase functions serve` (CI job `functions`).
// Env: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, JOB_SECRET, SUPABASE_DB_URL.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const dbUrl = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const jobSecret = process.env.JOB_SECRET ?? '';
const publishable = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
let db: pg.Client;

const run = (env: Record<string, string>) =>
  spawnSync(process.execPath, [resolve(import.meta.dirname, '../keepalive.ts')], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8', timeout: 30_000 });

beforeAll(async () => {
  if (!jobSecret || !publishable) throw new Error('JOB_SECRET and SUPABASE_PUBLISHABLE_KEY must be set for integration tests');
  db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
});
afterAll(async () => { await db?.end(); });

describe('STORY-097 keep-alive against local Supabase', () => {
  it('STORY-097 AC2 the script exits 0, prints "ok", and records a keep-alive heartbeat in the database', async () => {
    await db.query(`delete from public.job_heartbeats where job = 'keep-alive'`);
    const r = run({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: publishable, JOB_SECRET: jobSecret });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('ok');
    const { rows } = await db.query(`select extract(epoch from (now() - last_run_at)) as age_s from public.job_heartbeats where job = 'keep-alive'`);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].age_s)).toBeLessThan(60);
  });

  it('STORY-097 AC3 the script exits non-zero with "error:heartbeat_failed" when the job secret is wrong', () => {
    const r = run({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: publishable, JOB_SECRET: 'wrong-secret' });
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('error:heartbeat_failed');
  });

  it('STORY-097 AC3 the script exits non-zero when the Supabase URL is unreachable', () => {
    const r = run({ SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_PUBLISHABLE_KEY: publishable, JOB_SECRET: jobSecret });
    expect(r.status).toBe(1);
  });

  it('STORY-097 AC2 rpc/ping answers 1 to the publishable key (the database is reached, not only the gateway)', async () => {
    const res = await fetch(`${url}/rest/v1/rpc/ping`, { method: 'POST', headers: { apikey: publishable, 'content-type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(200);
    expect(await res.json()).toBe(1);
  });
});
