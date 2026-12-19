// Contract: the four purge functions are secret-gated stubs in slice 1. Real purge arrives in slice 4 (STORY-082 AC1-8 then).
// Needs `supabase start` and `supabase functions serve`. Env: SUPABASE_URL, JOB_SECRET, WATCHDOG_SECRET.
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const jobSecret = process.env.JOB_SECRET ?? '';
const watchdogSecret = process.env.WATCHDOG_SECRET ?? '';
const FUNCTIONS = ['purge-trash', 'expire-uploads', 'process-deletions', 'remove-orphan-auth-users'];

beforeAll(() => {
  if (!jobSecret || !watchdogSecret) throw new Error('JOB_SECRET and WATCHDOG_SECRET must be set for contract tests');
});

const call = (fn: string, headers: Record<string, string>, method = 'POST') =>
  fetch(`${url}/functions/v1/${fn}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'POST' ? '{}' : undefined });

describe.each(FUNCTIONS)('STORY-082 %s (slice 1 stub)', (fn) => {
  it(`STORY-082 ${fn} POST with the job secret returns 200 {"processed":0}`, async () => {
    const res = await call(fn, { 'x-job-secret': jobSecret });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ processed: 0 });
  });

  it(`STORY-082 ${fn} returns 401 {"error":"unauthorized"} without the secret, with a wrong one, an empty one, or the watchdog secret`, async () => {
    for (const headers of [{}, { 'x-job-secret': 'wrong' }, { 'x-job-secret': '' }, { 'x-watchdog-secret': watchdogSecret }, { 'x-job-secret': watchdogSecret }] as Record<string, string>[]) {
      const res = await call(fn, headers);
      expect(res.status, JSON.stringify(headers)).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
  });

  it(`STORY-082 ${fn} is idempotent: a second call also returns {"processed":0}`, async () => {
    await call(fn, { 'x-job-secret': jobSecret });
    const res = await call(fn, { 'x-job-secret': jobSecret });
    expect(await res.json()).toEqual({ processed: 0 });
  });
});
