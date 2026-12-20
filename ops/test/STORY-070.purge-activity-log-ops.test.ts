// STORY-070 AC10 (ops side): the daily job calls purge-activity-log, and the deploy smoke checks the eleven slice 3 functions.
// Written by devops next to the protected STORY-082 and STORY-097 tests, which pin the original four purges and seven smoke functions.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ACTIVITY_LOG_PURGE_FUNCTIONS, PURGE_FUNCTIONS, RATE_LIMIT_PURGE_FUNCTIONS, runActivityLogPurge, runRateLimitPurge } from '../purge.ts';
import { runDeploySmoke, SLICE3_FUNCTIONS } from '../deploy-smoke.ts';
import { loadWorkflow, readRepoFile } from './helpers/workflow.ts';

const base = 'http://supabase.test';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

describe('STORY-070 purge-activity-log in the daily job', () => {
  it('STORY-070 AC10 calls only purge-activity-log, POST with x-job-secret, and it is not part of the original four', async () => {
    expect([...ACTIVITY_LOG_PURGE_FUNCTIONS]).toEqual(['purge-activity-log']);
    expect(PURGE_FUNCTIONS).not.toContain('purge-activity-log');
    const calls: { url: string; init: RequestInit }[] = [];
    const fetch = vi.fn(async (url: any, init: RequestInit) => { calls.push({ url: String(url), init }); return json({ processed: 3 }); });
    const r = await runActivityLogPurge({ baseUrl: base, jobSecret: 'job-secret-test', fetch: fetch as any });
    expect(r).toEqual({ ok: true, failures: 0, results: [{ name: 'purge-activity-log', status: 200, processed: 3 }] });
    expect(calls.map((c) => c.url)).toEqual([`${base}/functions/v1/purge-activity-log`]);
    expect(calls[0]!.init.method).toBe('POST');
    expect((calls[0]!.init.headers as Record<string, string>)['x-job-secret']).toBe('job-secret-test');
  });

  it('STORY-070 AC10 a non-200 answer, a missing "processed" and a network error each count as one failure, without leaking the secret', async () => {
    for (const f of [async () => json({ error: 'x' }, 500), async () => json({ ok: true }), async () => { throw new TypeError('fetch failed'); }]) {
      const r = await runActivityLogPurge({ baseUrl: base, jobSecret: 'job-secret-test', fetch: f as any });
      expect([r.ok, r.failures]).toEqual([false, 1]);
      expect(JSON.stringify(r)).not.toContain('job-secret-test');
    }
  });

  it('STORY-070 AC10 CLI "activity-log" prints only "error:purge_failed:1" and exits 1 when the project is unreachable', () => {
    const run = (env: Record<string, string>) => spawnSync(process.execPath, [resolve(import.meta.dirname, '../purge.ts'), 'activity-log'], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8', timeout: 20_000 });
    const down = run({ SUPABASE_URL: 'http://127.0.0.1:9', JOB_SECRET: 'job-secret-test' });
    expect([down.status, down.stdout.trim()]).toEqual([1, 'error:purge_failed:1']);
    expect(run({}).stdout.trim()).toBe('error:config');
  });

  it('STORY-070 AC10 purge.yml has a separate activity-log step after the four purges and before the heartbeat, same secrets, runs even if the first failed', () => {
    const { doc } = loadWorkflow('purge.yml');
    const steps = Object.values(doc.jobs!).flatMap((j) => j.steps ?? []);
    const four = steps.findIndex((s) => s.run === 'node ops/purge.ts');
    const log = steps.findIndex((s) => s.run === 'node ops/purge.ts activity-log');
    const hb = steps.findIndex((s) => /ops\/heartbeat\.ts\s+purge/.test(s.run ?? ''));
    expect(four).toBeGreaterThanOrEqual(0);
    expect(log).toBeGreaterThan(four);
    expect(hb).toBeGreaterThan(log);
    expect(steps[log]!.if).toMatch(/always\(\)/);
    expect(steps[log]!.env).toEqual(steps[four]!.env);
    expect(steps[hb]!.if ?? '').not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
  });
});

describe('STORY-070 purge-rate-limit-hits in the daily job (security L9)', () => {
  it('STORY-070 L9 calls only purge-rate-limit-hits, POST with x-job-secret, and counts failures', async () => {
    expect([...RATE_LIMIT_PURGE_FUNCTIONS]).toEqual(['purge-rate-limit-hits']);
    expect(PURGE_FUNCTIONS).not.toContain('purge-rate-limit-hits');
    const calls: { url: string; init: RequestInit }[] = [];
    const ok = vi.fn(async (url: any, init: RequestInit) => { calls.push({ url: String(url), init }); return json({ processed: 7 }); });
    const r = await runRateLimitPurge({ baseUrl: base, jobSecret: 'job-secret-test', fetch: ok as any });
    expect(r).toEqual({ ok: true, failures: 0, results: [{ name: 'purge-rate-limit-hits', status: 200, processed: 7 }] });
    expect(calls.map((c) => c.url)).toEqual([`${base}/functions/v1/purge-rate-limit-hits`]);
    expect((calls[0]!.init.headers as Record<string, string>)['x-job-secret']).toBe('job-secret-test');
    const bad = await runRateLimitPurge({ baseUrl: base, jobSecret: 's', fetch: (async () => json({ error: 'x' }, 500)) as any });
    expect([bad.ok, bad.failures]).toEqual([false, 1]);
  });

  it('STORY-070 L9 purge.yml has its own always() step after the activity-log step and before the heartbeat, same env', () => {
    const { doc } = loadWorkflow('purge.yml');
    const steps = Object.values(doc.jobs!).flatMap((j) => j.steps ?? []);
    const log = steps.findIndex((s) => s.run === 'node ops/purge.ts activity-log');
    const rl = steps.findIndex((s) => s.run === 'node ops/purge.ts rate-limit');
    const hb = steps.findIndex((s) => /ops\/heartbeat\.ts\s+purge/.test(s.run ?? ''));
    expect(rl).toBeGreaterThan(log);
    expect(hb).toBeGreaterThan(rl);
    expect(steps[rl]!.if).toMatch(/always\(\)/);
    expect(steps[rl]!.env).toEqual(steps[log]!.env);
  });

  it('STORY-070 L9 CLI "rate-limit" prints only "error:purge_failed:1" when the project is unreachable', () => {
    const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../purge.ts'), 'rate-limit'], { env: { PATH: process.env.PATH ?? '', SUPABASE_URL: 'http://127.0.0.1:9', JOB_SECRET: 'job-secret-test' }, encoding: 'utf8', timeout: 20_000 });
    expect([r.status, r.stdout.trim()]).toEqual([1, 'error:purge_failed:1']);
  });
});

describe('STORY-070 deploy smoke covers the slice 3 functions', () => {
  const healthy = (overrides: Record<string, () => Response> = {}) => vi.fn(async (url: any) => {
    const u = String(url);
    const hit = Object.keys(overrides).find((k) => u.includes(k));
    if (hit) return overrides[hit]!();
    return u.endsWith('/rest/v1/rpc/ping') ? json(1) : json({ error: 'unauthorized' }, 401);
  }) as any;

  it('STORY-070 the seven slice 3 functions are listed, and the smoke POSTs to each without any secret', async () => {
    expect([...SLICE3_FUNCTIONS]).toEqual(['purge-activity-log', 'change-role', 'transfer-ownership', 'create-invite', 'list-invites', 'save-about-you', 'get-about-you', 'purge-rate-limit-hits', 'create-profile', 'approve-child-profile', 'decline-child-profile']);
    const f = healthy();
    expect(await runDeploySmoke({ baseUrl: base, publishableKey: 'sb_publishable_test', fetch: f }, SLICE3_FUNCTIONS)).toEqual({ ok: true });
    const calls = f.mock.calls as [string, RequestInit][];
    expect(calls).toHaveLength(1 + 7 + 11);
    for (const name of SLICE3_FUNCTIONS) {
      const c = calls.find(([u]) => u.endsWith(`/functions/v1/${name}`));
      expect(c, name).toBeDefined();
      expect(c![1].method).toBe('POST');
      expect(c![1].headers).toEqual({ 'content-type': 'application/json' });
    }
  });

  it('STORY-070 a slice 3 function that is not deployed (404) or not gated (200) fails the smoke', async () => {
    for (const name of SLICE3_FUNCTIONS) {
      for (const status of [404, 200]) {
        const f = healthy({ [`/functions/v1/${name}`]: () => json({}, status) });
        expect(await runDeploySmoke({ baseUrl: base, publishableKey: 'k', fetch: f }, SLICE3_FUNCTIONS)).toEqual({ ok: false, code: 'functions' });
      }
    }
  });

  it('STORY-070 the deploy workflow deploys every function (no --only list) and the smoke script passes the slice 3 list', () => {
    const wf = readRepoFile('.github/workflows/deploy-backend.yml');
    expect(wf).toMatch(/supabase functions deploy --workdir backend --use-api --yes\s*$/m);
    expect(readRepoFile('ops/deploy-smoke.ts')).toMatch(/SLICE3_FUNCTIONS\);/);
  });
});

describe('STORY-070 CLI telemetry is off in every workflow that runs the Supabase CLI', () => {
  it('STORY-070 ci.yml sets DO_NOT_TRACK and SUPABASE_TELEMETRY_DISABLED to "1" at the top level, and WEB_ORIGIN matches the e2e web origin', () => {
    const env = (loadWorkflow('ci.yml').doc as any).env as Record<string, string>;
    expect(env.DO_NOT_TRACK).toBe('1');
    expect(env.SUPABASE_TELEMETRY_DISABLED).toBe('1');
    expect(readRepoFile('apps/web/playwright.config.ts')).toContain(`const PORT = ${new URL(env.WEB_ORIGIN!).port};`);
    expect(readRepoFile('scripts/ci/serve-functions.sh')).toMatch(/WEB_ORIGIN=%s/);
  });

  it('STORY-070 deploy-backend.yml sets both at job level', () => {
    const job = Object.values(loadWorkflow('deploy-backend.yml').doc.jobs!)[0] as any;
    expect([job.env.DO_NOT_TRACK, job.env.SUPABASE_TELEMETRY_DISABLED]).toEqual(['1', '1']);
  });
});
