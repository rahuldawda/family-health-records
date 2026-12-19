import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PURGE_FUNCTIONS, runPurge } from '../purge.ts';
import { describeOpsWorkflowShape, loadWorkflow, triggers } from './helpers/workflow.ts';

describe('STORY-082 purge workflow (wiring only; real purge arrives in slice 4)', () => {
  describeOpsWorkflowShape({ story: 'STORY-082', file: 'purge.yml', jobName: 'purge', heartbeatRun: /node\s+ops\/heartbeat\.ts\s+purge\b/ });

  it('STORY-082 purge.yml runs once a day (nightly maintenance, so Trash never exceeds 31 days)', () => {
    const crons = triggers(loadWorkflow('purge.yml').doc).schedule.map((s: any) => s.cron.trim());
    expect(crons).toHaveLength(1);
    expect(crons[0]).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
  });

  it('STORY-082 purge.yml runs ops/purge.ts with JOB_SECRET, before the heartbeat step, and holds no database credential', () => {
    const { doc, text } = loadWorkflow('purge.yml');
    const steps = Object.values(doc.jobs!).flatMap((j) => j.steps ?? []);
    const purgeIdx = steps.findIndex((s) => /node\s+ops\/purge\.ts/.test(s.run ?? ''));
    const hbIdx = steps.findIndex((s) => /ops\/heartbeat\.ts\s+purge/.test(s.run ?? ''));
    expect(purgeIdx).toBeGreaterThanOrEqual(0);
    expect(hbIdx).toBeGreaterThan(purgeIdx);
    expect(text).toMatch(/secrets\.JOB_SECRET/);
    expect(text).not.toMatch(/POOLER|DB_URL|DATABASE_URL|service_role|SERVICE_ROLE|sb_secret/i);
  });
});

describe('STORY-082 ops/purge.ts', () => {
  const base = 'http://supabase.test';
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

  it('STORY-082 calls the four purge functions in this order, each POST with x-job-secret', async () => {
    expect([...PURGE_FUNCTIONS]).toEqual(['purge-trash', 'expire-uploads', 'process-deletions', 'remove-orphan-auth-users']);
    const calls: { url: string; init: RequestInit }[] = [];
    const fetch = vi.fn(async (url: any, init: RequestInit) => { calls.push({ url: String(url), init }); return json({ processed: 0 }); });
    const r = await runPurge({ baseUrl: base, jobSecret: 'job-secret-test', fetch: fetch as any });
    expect(r.ok).toBe(true);
    expect(calls.map((c) => c.url)).toEqual(PURGE_FUNCTIONS.map((f) => `${base}/functions/v1/${f}`));
    for (const c of calls) {
      expect(c.init.method).toBe('POST');
      expect((c.init.headers as Record<string, string>)['x-job-secret']).toBe('job-secret-test');
    }
  });

  it('STORY-082 AC4 a failing function does not stop the others, and the run reports failure with a failure count', async () => {
    const fetch = vi.fn(async (url: any) => (String(url).endsWith('/expire-uploads') ? json({ error: 'x' }, 500) : json({ processed: 0 })));
    const r = await runPurge({ baseUrl: base, jobSecret: 's', fetch: fetch as any });
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(r.ok).toBe(false);
    expect(r.failures).toBe(1);
  });

  it('STORY-082 a 200 answer without a numeric "processed" counts as a failure', async () => {
    const fetch = vi.fn(async () => json({ ok: true }));
    const r = await runPurge({ baseUrl: base, jobSecret: 's', fetch: fetch as any });
    expect([r.ok, r.failures]).toEqual([false, 4]);
  });

  it('STORY-082 a thrown network error counts as a failure and does not leak the secret', async () => {
    const fetch = vi.fn(async () => { throw new TypeError('fetch failed'); });
    const r = await runPurge({ baseUrl: base, jobSecret: 'job-secret-test', fetch: fetch as any });
    expect([r.ok, r.failures]).toEqual([false, 4]);
    expect(JSON.stringify(r)).not.toContain('job-secret-test');
  });

  it('STORY-082 CLI prints only "error:purge_failed:4" and exits 1 when the project is unreachable; "error:config" without env', () => {
    const run = (env: Record<string, string>) => spawnSync(process.execPath, [resolve(import.meta.dirname, '../purge.ts')], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8', timeout: 20_000 });
    const down = run({ SUPABASE_URL: 'http://127.0.0.1:9', JOB_SECRET: 'job-secret-test' });
    expect([down.status, down.stdout.trim()]).toEqual([1, 'error:purge_failed:4']);
    const none = run({});
    expect([none.status, none.stdout.trim()]).toEqual([1, 'error:config']);
  });
});
