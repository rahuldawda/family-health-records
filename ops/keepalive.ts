// Daily keep-alive: a real request that reaches the database (rpc/ping), then the keep-alive heartbeat.
// Holds no database credential. Only node: built-ins. STORY-097.
import { sendHeartbeat } from './heartbeat.ts';

export type KeepAliveResult = { ok: true } | { ok: false; code: 'config' | 'ping_failed' | 'heartbeat_failed' | 'network' };

export async function runKeepAlive(o: {
  baseUrl: string;
  publishableKey: string;
  jobSecret: string;
  fetch: typeof globalThis.fetch;
}): Promise<KeepAliveResult> {
  if (!o.baseUrl || !o.publishableKey || !o.jobSecret) return { ok: false, code: 'config' };
  try {
    const res = await o.fetch(`${o.baseUrl}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: { apikey: o.publishableKey, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status < 200 || res.status > 299) return { ok: false, code: 'ping_failed' };
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { ok: false, code: 'ping_failed' };
    }
    if (body !== 1) return { ok: false, code: 'ping_failed' };
    const hb = await sendHeartbeat('keep-alive', { baseUrl: o.baseUrl, jobSecret: o.jobSecret, fetch: o.fetch });
    return hb.ok ? { ok: true } : { ok: false, code: 'heartbeat_failed' };
  } catch {
    return { ok: false, code: 'network' };
  }
}

async function main(): Promise<number> {
  const r = await runKeepAlive({
    baseUrl: (process.env.SUPABASE_URL ?? '').replace(/\/+$/, ''),
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '',
    jobSecret: process.env.JOB_SECRET ?? '',
    fetch: globalThis.fetch,
  });
  process.stdout.write(r.ok ? 'ok\n' : `error:${r.code}\n`);
  return r.ok ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
