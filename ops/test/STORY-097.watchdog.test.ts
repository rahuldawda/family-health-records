// Unit: the Cloudflare Worker logic with an injected fetch (mocked ops-status, GitHub and Supabase). No network.
import { describe, expect, it, vi } from 'vitest';
import worker, { runWatchdog } from '../watchdog/worker.ts';
import { readRepoFile } from './helpers/workflow.ts';

const env = {
  SUPABASE_URL: 'https://proj.supabase.test',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  WATCHDOG_SECRET: 'watchdog-secret-test',
  GITHUB_WATCHDOG_TOKEN: 'github-token-test',
  GITHUB_REPO: 'owner/repo',
};
const ALL_ON_TIME = { 'keep-alive': 'on_time', backup: 'on_time', 'restore-test': 'on_time', usage: 'on_time', purge: 'on_time' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

interface Call { method: string; url: string; headers: Record<string, string>; body?: any }
/** A mock of Supabase + GitHub. `workflows` maps workflow file -> state. `openIssues` are titles of already-open watchdog issues. */
function mock(opts: { status?: Record<string, string>; statusCode?: number; workflows?: Record<string, string>; openIssues?: string[] }) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: any, init: RequestInit = {}) => {
    const url = String(input);
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    calls.push({ method, url, headers, body: init.body ? JSON.parse(init.body as string) : undefined });
    if (url.endsWith('/rest/v1/rpc/ping')) return json(1);
    if (url.endsWith('/functions/v1/ops-status')) return json(opts.status ?? ALL_ON_TIME, opts.statusCode ?? 200);
    if (url.startsWith('https://api.github.com/repos/owner/repo/issues') && method === 'GET') return json((opts.openIssues ?? []).map((title, i) => ({ number: i + 1, title })));
    if (url === 'https://api.github.com/repos/owner/repo/issues' && method === 'POST') return json({ number: 99 }, 201);
    const wf = url.match(/^https:\/\/api\.github\.com\/repos\/owner\/repo\/actions\/workflows\/([\w.-]+\.yml)(\/enable)?$/);
    if (wf && method === 'GET') return json({ id: 1, path: `.github/workflows/${wf[1]}`, state: (opts.workflows ?? {})[wf[1]!] ?? 'active' });
    if (wf && wf[2] && method === 'PUT') return new Response(null, { status: 204 });
    return json({ message: 'unexpected call' }, 500);
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}
const github = (calls: Call[]) => calls.filter((c) => c.url.startsWith('https://api.github.com'));

describe('STORY-097 watchdog Worker (ops/watchdog/worker.ts)', () => {
  it('STORY-097 AC7 when every job is on time it pings Supabase, reads ops-status, and makes no GitHub call at all', async () => {
    const m = mock({});
    const r = await runWatchdog(env, m.fetch);
    expect(r).toEqual({ late: [] });
    const ping = m.calls.find((c) => c.url === `${env.SUPABASE_URL}/rest/v1/rpc/ping`)!;
    expect(ping.method).toBe('POST');
    expect(ping.headers.apikey).toBe(env.SUPABASE_PUBLISHABLE_KEY);
    const status = m.calls.find((c) => c.url === `${env.SUPABASE_URL}/functions/v1/ops-status`)!;
    expect(status.method).toBe('GET');
    expect(status.headers['x-watchdog-secret']).toBe(env.WATCHDOG_SECRET);
    expect(github(m.calls)).toEqual([]);
  });

  it('STORY-097 AC7 when "backup" is late it opens one GitHub issue titled "Late job: backup" with the fine-grained token', async () => {
    const m = mock({ status: { ...ALL_ON_TIME, backup: 'late' } });
    const r = await runWatchdog(env, m.fetch);
    expect(r).toEqual({ late: ['backup'] });
    const posts = github(m.calls).filter((c) => c.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.url).toBe('https://api.github.com/repos/owner/repo/issues');
    expect(posts[0]!.headers.authorization).toBe(`Bearer ${env.GITHUB_WATCHDOG_TOKEN}`);
    expect(posts[0]!.body.title).toBe('Late job: backup');
    expect(posts[0]!.body.labels).toContain('watchdog');
    expect(String(posts[0]!.body.body)).toContain('backup');
    expect(JSON.stringify(posts[0]!.body)).not.toContain(env.WATCHDOG_SECRET);
    expect(JSON.stringify(posts[0]!.body)).not.toContain(env.GITHUB_WATCHDOG_TOKEN);
  });

  it('STORY-097 AC7 it opens one issue per late job and not a second issue for a job that already has an open one', async () => {
    const m = mock({ status: { ...ALL_ON_TIME, backup: 'late', usage: 'late' }, openIssues: ['Late job: backup'] });
    const r = await runWatchdog(env, m.fetch);
    expect(r.late.sort()).toEqual(['backup', 'usage']);
    const titles = github(m.calls).filter((c) => c.method === 'POST').map((c) => c.body.title);
    expect(titles).toEqual(['Late job: usage']);
  });

  it('STORY-097 AC7 it re-enables the late job\'s workflow when GitHub disabled it for inactivity', async () => {
    const m = mock({ status: { ...ALL_ON_TIME, 'keep-alive': 'late' }, workflows: { 'keep-alive.yml': 'disabled_inactivity' } });
    await runWatchdog(env, m.fetch);
    const put = github(m.calls).find((c) => c.method === 'PUT');
    expect(put?.url).toBe('https://api.github.com/repos/owner/repo/actions/workflows/keep-alive.yml/enable');
    expect(put?.headers.authorization).toBe(`Bearer ${env.GITHUB_WATCHDOG_TOKEN}`);
  });

  it('STORY-097 AC7 it does not call enable for a late job whose workflow is still active', async () => {
    const m = mock({ status: { ...ALL_ON_TIME, purge: 'late' }, workflows: { 'purge.yml': 'active' } });
    await runWatchdog(env, m.fetch);
    expect(github(m.calls).filter((c) => c.method === 'PUT')).toEqual([]);
  });

  it('STORY-097 AC7 each late job maps to its own workflow file (restore-test -> restore-test.yml)', async () => {
    const m = mock({ status: { ...ALL_ON_TIME, 'restore-test': 'late' }, workflows: { 'restore-test.yml': 'disabled_inactivity' } });
    await runWatchdog(env, m.fetch);
    expect(github(m.calls).some((c) => c.method === 'PUT' && c.url.endsWith('/workflows/restore-test.yml/enable'))).toBe(true);
  });

  it('STORY-097 AC7 it rejects (so the Cloudflare run shows as failed) when ops-status does not answer 200', async () => {
    const m = mock({ statusCode: 500 });
    await expect(runWatchdog(env, m.fetch)).rejects.toThrow();
  });

  it('STORY-097 AC7 the scheduled handler runs the watchdog through ctx.waitUntil using the global fetch', async () => {
    const m = mock({ status: { ...ALL_ON_TIME, usage: 'late' } });
    vi.stubGlobal('fetch', m.fetch);
    try {
      const waited: Promise<unknown>[] = [];
      await (worker as any).scheduled({ cron: '0 5 * * *', scheduledTime: Date.now() }, env, { waitUntil: (p: Promise<unknown>) => waited.push(p) });
      expect(waited).toHaveLength(1);
      await Promise.all(waited);
      expect(github(m.calls).some((c) => c.method === 'POST')).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });

  it('STORY-097 AC7 the Worker source holds no database credential and no service-role key', () => {
    const src = readRepoFile('ops/watchdog/worker.ts');
    expect(src).not.toMatch(/postgres(ql)?:\/\//i);
    expect(src).not.toMatch(/POOLER|DB_URL|DATABASE_URL|DB_PASSWORD|service_role|SERVICE_ROLE|sb_secret|JOB_SECRET/);
  });
});
