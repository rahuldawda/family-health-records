// Unit level: no network beyond loopback, no Docker. The CLI is spawned against a closed loopback port.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runKeepAlive } from '../keepalive.ts';
import { JOBS, sendHeartbeat } from '../heartbeat.ts';

const base = 'http://supabase.test';
const opts = { baseUrl: base, publishableKey: 'sb_publishable_test', jobSecret: 'job-secret-test' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('STORY-097 keep-alive logic (ops/keepalive.ts, ops/heartbeat.ts)', () => {
  it('STORY-097 AC2 pings rpc/ping with the publishable key, then sends the keep-alive heartbeat with the job secret, and returns ok', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return url.endsWith('/rest/v1/rpc/ping') ? json(1) : json({ ok: true });
    });
    const r = await runKeepAlive({ ...opts, fetch: fetch as any });
    expect(r).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.url).toBe(`${base}/rest/v1/rpc/ping`);
    expect(calls[0]!.init.method).toBe('POST');
    expect((calls[0]!.init.headers as Record<string, string>).apikey).toBe('sb_publishable_test');
    expect(calls[1]!.url).toBe(`${base}/functions/v1/ops-heartbeat`);
    expect(calls[1]!.init.method).toBe('POST');
    expect((calls[1]!.init.headers as Record<string, string>)['x-job-secret']).toBe('job-secret-test');
    expect(JSON.parse(calls[1]!.init.body as string)).toEqual({ job: 'keep-alive' });
  });

  it('STORY-097 AC3 fails with code ping_failed when rpc/ping errors, and sends no heartbeat', async () => {
    const fetch = vi.fn(async () => json({ message: 'down' }, 503));
    expect(await runKeepAlive({ ...opts, fetch: fetch as any })).toEqual({ ok: false, code: 'ping_failed' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('STORY-097 AC3 fails with code ping_failed when rpc/ping answers anything other than 1', async () => {
    const fetch = vi.fn(async () => json(2));
    expect(await runKeepAlive({ ...opts, fetch: fetch as any })).toEqual({ ok: false, code: 'ping_failed' });
  });

  it('STORY-097 AC3 fails with code heartbeat_failed when ops-heartbeat answers an error', async () => {
    const fetch = vi.fn(async (url: string) => (url.includes('rpc/ping') ? json(1) : json({ error: 'unauthorized' }, 401)));
    expect(await runKeepAlive({ ...opts, fetch: fetch as any })).toEqual({ ok: false, code: 'heartbeat_failed' });
  });

  it('STORY-097 AC3 fails with code network when the request throws', async () => {
    const fetch = vi.fn(async () => { throw new TypeError('fetch failed'); });
    expect(await runKeepAlive({ ...opts, fetch: fetch as any })).toEqual({ ok: false, code: 'network' });
  });

  it('STORY-097 AC3 fails with code config when a required value is missing, without any request', async () => {
    const fetch = vi.fn();
    expect(await runKeepAlive({ ...opts, jobSecret: '', fetch: fetch as any })).toEqual({ ok: false, code: 'config' });
    expect(await runKeepAlive({ ...opts, publishableKey: '', fetch: fetch as any })).toEqual({ ok: false, code: 'config' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('STORY-097 heartbeat accepts exactly the five job names and posts {"job": name}', async () => {
    expect([...JOBS]).toEqual(['keep-alive', 'backup', 'restore-test', 'usage', 'purge']);
    const bodies: string[] = [];
    const fetch = vi.fn(async (_u: string, init: RequestInit) => { bodies.push(init.body as string); return json({ ok: true }); });
    for (const job of JOBS) expect(await sendHeartbeat(job, { baseUrl: base, jobSecret: 's', fetch: fetch as any })).toEqual({ ok: true });
    expect(bodies.map((b) => JSON.parse(b).job)).toEqual([...JOBS]);
  });

  it('STORY-097 heartbeat returns {ok:false,status} on a non-2xx answer', async () => {
    const fetch = vi.fn(async () => json({ error: 'unauthorized' }, 401));
    expect(await sendHeartbeat('backup', { baseUrl: base, jobSecret: 'bad', fetch: fetch as any })).toEqual({ ok: false, status: 401 });
  });

  const cli = (script: string, args: string[], env: Record<string, string>) =>
    spawnSync(process.execPath, [resolve(import.meta.dirname, '..', script), ...args], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8', timeout: 20_000 });

  it('STORY-097 AC3 CLI exits non-zero and prints only "error:network" when the project is unreachable', () => {
    const r = cli('keepalive.ts', [], { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', JOB_SECRET: 'job-secret-test' });
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('error:network');
    expect(r.stdout + r.stderr).not.toContain('job-secret-test');
  });

  it('STORY-097 AC5 CLI prints only "error:config" and exits 1 when env is missing', () => {
    const r = cli('keepalive.ts', [], {});
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('error:config');
  });

  it('STORY-097 heartbeat CLI rejects an unknown job name with exit code 2 and no request', () => {
    const r = cli('heartbeat.ts', ['not-a-job'], { SUPABASE_URL: 'http://127.0.0.1:9', JOB_SECRET: 's' });
    expect(r.status).toBe(2);
    expect(r.stdout.trim()).toBe('error:unknown_job');
  });
});
