// After a deploy (deploy-backend.yml): the hosted project answers ping() and every ops Edge Function is
// deployed AND gated, i.e. it answers 401 to a request without a secret. Sends no secret anywhere.
// Only node: built-ins. STORY-097.
//   node ops/deploy-smoke.ts        env: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY

export type DeploySmokeResult = { ok: true } | { ok: false; code: 'config' | 'ping' | 'functions' | 'network' };

const FUNCTIONS = [
  'ops-heartbeat',
  'ops-status',
  'ops-usage',
  'purge-trash',
  'expire-uploads',
  'process-deletions',
  'remove-orphan-auth-users',
] as const;

/** Slice 3 functions, checked on top of the seven above: the job function answers 401 without x-job-secret, the others 401 without a session token. */
export const SLICE3_FUNCTIONS = ['purge-activity-log', 'change-role', 'transfer-ownership', 'create-invite', 'list-invites', 'save-about-you', 'get-about-you', 'purge-rate-limit-hits', 'create-profile', 'approve-child-profile', 'decline-child-profile'] as const;

/** The 20-character project ref from a bare ref or from https://<ref>.supabase.co; null otherwise. */
export function projectRefFrom(value: string): string | null {
  const v = value.trim();
  const bare = /^[a-z]{20}$/.exec(v);
  if (bare) return v;
  const url = /^https:\/\/([a-z]{20})\.supabase\.co\/?$/.exec(v);
  return url ? url[1]! : null;
}

export async function runDeploySmoke(o: {
  baseUrl: string;
  publishableKey: string;
  fetch: typeof globalThis.fetch;
}, extraFunctions: readonly string[] = []): Promise<DeploySmokeResult> {
  if (!o.baseUrl || !o.publishableKey) return { ok: false, code: 'config' };
  try {
    const ping = await o.fetch(`${o.baseUrl}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: { apikey: o.publishableKey, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(20_000),
    });
    if (ping.status < 200 || ping.status > 299) return { ok: false, code: 'ping' };
    let body: unknown;
    try {
      body = await ping.json();
    } catch {
      return { ok: false, code: 'ping' };
    }
    if (body !== 1) return { ok: false, code: 'ping' };

    for (const name of [...FUNCTIONS, ...extraFunctions]) {
      const get = name === 'ops-status';
      const res = await o.fetch(`${o.baseUrl}/functions/v1/${name}`, {
        method: get ? 'GET' : 'POST',
        headers: get ? {} : { 'content-type': 'application/json' },
        ...(get ? {} : { body: '{}' }),
        signal: AbortSignal.timeout(20_000),
      });
      // 401 = deployed and refusing a request without its secret. 404 = not deployed; 2xx = not gated.
      if (res.status !== 401) return { ok: false, code: 'functions' };
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'network' };
  }
}

/**
 * STORY-086 AC9: "Confirm email" is on in the hosted project (Auth reports that as mailer_autoconfirm: false). With it off, Auth takes an address
 * that Google has not verified for a verified one. A deploy never pushes config.toml, so the setting can only be read. Anything but a clear false fails.
 * Passkeys are off too: with a stolen session one could be added, and it signs in for good. An older Auth that has no passkeys does not name them.
 */
export async function checkAuthSettings(o: {
  baseUrl: string;
  publishableKey: string;
  fetch: typeof globalThis.fetch;
}): Promise<{ ok: true } | { ok: false; code: 'auth_settings' | 'network' }> {
  try {
    const res = await o.fetch(`${o.baseUrl}/auth/v1/settings`, { headers: { apikey: o.publishableKey }, signal: AbortSignal.timeout(20_000) });
    if (res.status !== 200) return { ok: false, code: 'auth_settings' };
    const body = (await res.json().catch(() => null)) as { mailer_autoconfirm?: unknown; passkeys_enabled?: unknown } | null;
    return body?.mailer_autoconfirm === false && (body.passkeys_enabled ?? false) === false ? { ok: true } : { ok: false, code: 'auth_settings' };
  } catch {
    return { ok: false, code: 'network' };
  }
}

async function main(): Promise<number> {
  const project = {
    baseUrl: (process.env.SUPABASE_URL ?? '').replace(/\/+$/, ''),
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '',
    fetch: globalThis.fetch,
  };
  const smoke = await runDeploySmoke(project, SLICE3_FUNCTIONS);
  const r = smoke.ok ? await checkAuthSettings(project) : smoke;
  process.stdout.write(r.ok ? 'ok\n' : `error:${r.code}\n`);
  return r.ok ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
