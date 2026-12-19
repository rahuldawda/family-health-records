// Unit level: no network beyond loopback, no Docker. STORY-097: the keep-alive needs ping() and the ops functions on the hosted project.
// Acceptance tests written before the code (qa-lead). Do not weaken or delete: changes go through qa-lead and the team lead.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { envName, jobsOf, loadWorkflow, triggers } from './helpers/workflow.ts';
import { projectRefFrom, runDeploySmoke } from '../deploy-smoke.ts';

const FILE = 'deploy-backend.yml';
const steps = () => jobsOf(loadWorkflow(FILE).doc)[0]!.steps ?? [];
const runIdx = (re: RegExp) => steps().findIndex((s) => re.test(s.run ?? ''));

describe('STORY-097 deploy-backend workflow shape (.github/workflows/deploy-backend.yml)', () => {
  it('STORY-097 deploy triggers: workflow_dispatch, and push to main limited to paths including backend/supabase/**', () => {
    const on = triggers(loadWorkflow(FILE).doc);
    expect('workflow_dispatch' in on).toBe(true);
    expect(on.push?.branches).toEqual(['main']);
    expect(on.push?.paths).toContain('backend/supabase/**');
  });

  it('STORY-097 deploy has no pull_request, pull_request_target or schedule trigger', () => {
    const on = triggers(loadWorkflow(FILE).doc);
    for (const forbidden of ['pull_request', 'pull_request_target', 'schedule']) expect(forbidden in on).toBe(false);
  });

  it('STORY-097 deploy sets top-level permissions to an empty mapping', () => {
    expect(loadWorkflow(FILE).doc.permissions).toEqual({});
  });

  it('STORY-097 deploy has exactly one job, in environment production, skipped until vars.SUPABASE_PROJECT_REF is set', () => {
    const jobs = jobsOf(loadWorkflow(FILE).doc);
    expect(jobs).toHaveLength(1);
    expect(envName(jobs[0]!)).toBe('production');
    expect(jobs[0]!.if).toMatch(/vars\.SUPABASE_PROJECT_REF\s*!=\s*(''|"")/);
  });

  it('STORY-097 deploy never cancels a running deploy: one fixed concurrency group, cancel-in-progress false, so only one deploy is in flight', () => {
    const c = loadWorkflow(FILE).doc.concurrency as { group?: string; 'cancel-in-progress'?: unknown } | undefined;
    expect(typeof c?.group).toBe('string');
    expect(c!.group).not.toMatch(/\$\{\{/); // fixed, not per-ref or per-run: all deploys share one slot
    // A cancel mid `supabase db push` / `functions deploy` can leave some migration files applied and functions out of step.
    expect(c!['cancel-in-progress']).toBe(false);
  });

  it('STORY-097 deploy job runs only on refs/heads/main (workflow_dispatch can start from any branch)', () => {
    const cond = jobsOf(loadWorkflow(FILE).doc)[0]!.if ?? '';
    expect(cond).toMatch(/github\.ref\s*==\s*'refs\/heads\/main'/);
  });

  it('STORY-097 deploy pins every action to a 40-hex commit and supabase/setup-cli to CLI 3.7.0', () => {
    const all = steps();
    const uses = all.map((s) => s.uses).filter(Boolean) as string[];
    expect(uses.length).toBeGreaterThanOrEqual(1);
    for (const u of uses) expect(u, `unpinned action ${u}`).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
    const setup = all.find((s) => s.uses?.startsWith('supabase/setup-cli@'));
    expect(setup, 'supabase/setup-cli step').toBeDefined();
    expect(String((setup!.with as Record<string, unknown> | undefined)?.version)).toBe('3.7.0');
  });

  it('STORY-097 deploy uploads no artifact, never echoes a secret and never turns on shell tracing', () => {
    const { text } = loadWorkflow(FILE);
    expect(text).not.toMatch(/upload-artifact/);
    expect(text).not.toMatch(/echo[^\n]*\$\{\{\s*secrets\./);
    expect(text).not.toMatch(/\bset\s+-[a-z]*x|bash\s+-[a-z]*x/);
  });

  it('STORY-097 deploy reads exactly secrets.SUPABASE_ACCESS_TOKEN and secrets.SUPABASE_DB_PASSWORD, nothing from the ops environment', () => {
    const { text } = loadWorkflow(FILE);
    const names = new Set([...text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]));
    expect([...names].sort()).toEqual(['SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD']);
    expect(text).not.toMatch(/JOB_SECRET|SUPABASE_DB_POOLER_URL|POOLER|\bB2_|\bR2_|sb_secret|service_role|SERVICE_ROLE/i);
  });

  it('STORY-097 deploy runs link, db push, functions deploy (each with --workdir backend), in that order, before the smoke check', () => {
    const link = runIdx(/supabase\s+link\b/);
    const push = runIdx(/supabase\s+db\s+push\b/);
    const fn = runIdx(/supabase\s+functions\s+deploy\b/);
    const smoke = runIdx(/node\s+ops\/deploy-smoke\.ts/);
    for (const i of [link, push, fn, smoke]) expect(i).toBeGreaterThanOrEqual(0);
    expect(link).toBeLessThan(push);
    expect(push).toBeLessThan(fn);
    expect(fn).toBeLessThan(smoke);
    for (const i of [link, push, fn]) expect(steps()[i]!.run).toMatch(/--workdir\s+backend\b/);
  });

  it('STORY-097 deploy ends with the smoke check, which runs only when everything before it succeeded', () => {
    const all = steps();
    const last = all[all.length - 1]!;
    expect(last.run ?? '').toMatch(/node\s+ops\/deploy-smoke\.ts/);
    expect(last.if ?? '').not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
  });
});

const base = 'https://abcdefghijklmnopqrst.supabase.co';
const FUNCS = ['ops-heartbeat', 'ops-status', 'ops-usage', 'purge-trash', 'expire-uploads', 'process-deletions', 'remove-orphan-auth-users'];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const o = (f: typeof fetch) => ({ baseUrl: base, publishableKey: 'sb_publishable_test', fetch: f });

/** A healthy project: ping answers 1, every function answers 401 to a request without a secret. */
function healthy(overrides: Record<string, () => Response> = {}) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const hit = Object.keys(overrides).find((k) => u.includes(k));
    if (hit) return overrides[hit]!();
    if (u.endsWith('/rest/v1/rpc/ping')) return json(1);
    return json({ error: 'unauthorized' }, 401);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe('STORY-097 runDeploySmoke (ops/deploy-smoke.ts)', () => {
  it('STORY-097 smoke succeeds when ping returns 1 and all seven functions answer 401', async () => {
    const f = healthy();
    expect(await runDeploySmoke(o(f))).toEqual({ ok: true });
    const calls = (f as any).mock.calls as [string, RequestInit][];
    expect(calls).toHaveLength(8);
    const ping = calls.find(([u]) => u === `${base}/rest/v1/rpc/ping`)!;
    expect(ping[1].method).toBe('POST');
    expect((ping[1].headers as Record<string, string>).apikey).toBe('sb_publishable_test');
    for (const name of FUNCS) {
      const c = calls.find(([u]) => u.includes(`/functions/v1/${name}`));
      expect(c, name).toBeDefined();
      expect(c![1].method, name).toBe(name === 'ops-status' ? 'GET' : 'POST');
    }
  });

  it('STORY-097 smoke sends no secret to the functions: no service-role, job secret or bearer token', async () => {
    const f = healthy();
    await runDeploySmoke(o(f));
    const calls = (f as any).mock.calls as [string, RequestInit][];
    for (const [u, init] of calls.filter(([u]) => u.includes('/functions/v1/'))) {
      const h = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
      expect(h.authorization, u).toBeUndefined();
      expect(h['x-job-secret'], u).toBeUndefined();
      expect(JSON.stringify(h), u).not.toMatch(/secret|service_role/i);
    }
  });

  it.each([
    ['a non-2xx status', () => json({ error: 'x' }, 500)],
    ['a 2xx whose body is not 1', () => json(2)],
    ['a 2xx whose body is not JSON', () => new Response('<html>', { status: 200 })],
  ])('STORY-097 smoke returns code ping when ping answers with %s', async (_n, resp) => {
    expect(await runDeploySmoke(o(healthy({ '/rpc/ping': resp })))).toEqual({ ok: false, code: 'ping' });
  });

  it.each(FUNCS)('STORY-097 smoke returns code functions when %s answers 404 (not deployed)', async (name) => {
    expect(await runDeploySmoke(o(healthy({ [`/functions/v1/${name}`]: () => json({ error: 'NOT_FOUND' }, 404 ) })))).toEqual({ ok: false, code: 'functions' });
  });

  it('STORY-097 smoke returns code functions when a function answers 200 without a secret (not gated)', async () => {
    expect(await runDeploySmoke(o(healthy({ '/functions/v1/purge-trash': () => json({ ok: true }) })))).toEqual({ ok: false, code: 'functions' });
  });

  it('STORY-097 smoke returns code network when fetch throws', async () => {
    const f = vi.fn(async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
    expect(await runDeploySmoke(o(f))).toEqual({ ok: false, code: 'network' });
  });

  it.each([
    ['baseUrl', { baseUrl: '' }],
    ['publishableKey', { publishableKey: '' }],
  ])('STORY-097 smoke returns code config and makes zero requests when %s is empty', async (_n, patch) => {
    const f = healthy();
    expect(await runDeploySmoke({ ...o(f), ...patch })).toEqual({ ok: false, code: 'config' });
    expect((f as any).mock.calls).toHaveLength(0);
  });

  const cli = (env: Record<string, string>) =>
    spawnSync(process.execPath, [resolve(import.meta.dirname, '..', 'deploy-smoke.ts')], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8', timeout: 20_000 });

  it('STORY-097 smoke CLI prints only "error:config" and exits 1 when env is missing', () => {
    const r = cli({});
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('error:config');
  });

  it('STORY-097 smoke CLI prints only "error:network", exits 1 and never prints the key when the project is unreachable', () => {
    const r = cli({ SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' });
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('error:network');
    expect(r.stdout + r.stderr).not.toContain('sb_publishable_test');
  });
});

describe('STORY-097 projectRefFrom (ops/deploy-smoke.ts)', () => {
  const ref = 'abcdefghijklmnopqrst';
  it.each([
    [ref, ref],
    [`https://${ref}.supabase.co`, ref],
    [`https://${ref}.supabase.co/`, ref],
    [`  ${ref}\n`, ref],
  ])('STORY-097 projectRefFrom(%j) returns the ref', (input, want) => {
    expect(projectRefFrom(input)).toBe(want);
  });

  it.each([
    [''],
    ['abc'],
    [ref.toUpperCase()],
    [`${ref}x`],
    [ref.slice(1)],
    [`https://${ref}.example.com`],
    [`https://evil.com/${ref}.supabase.co`],
    [`https://${ref}.supabase.co.evil.com`],
    ['https://supabase.co'],
    ['not a url'],
  ])('STORY-097 projectRefFrom(%j) returns null', (input) => {
    expect(projectRefFrom(input)).toBeNull();
  });
});
