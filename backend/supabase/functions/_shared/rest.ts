// A minimal service-role client for the slice 2 functions: PostgREST RPC and Auth "get user", over fetch, with no dependency to
// download at boot. The service role key comes from the runtime environment and never leaves this module's requests.
// Nothing here logs; an error carries only the database code and the fixed message our own functions raise.

export interface RpcError { code: string; message: string }
export type RpcResult<T> = { data: T; error: null } | { data: null; error: RpcError };

function runtime(): { url: string; key: string } {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('missing_runtime_env');
  return { url: url.replace(/\/+$/, ''), key };
}

/** Calls public.<fn>(args) as service_role. An error answer becomes { error: { code, message } } (the SQLSTATE and the raised text). */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  const { url, key } = runtime();
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: key, authorization: `Bearer ${key}` },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const body: unknown = (() => { try { return text === '' ? null : JSON.parse(text); } catch { return null; } })();
  if (!res.ok) {
    const e = (body ?? {}) as { code?: unknown; message?: unknown };
    return { data: null, error: { code: typeof e.code === 'string' ? e.code : 'unknown', message: typeof e.message === 'string' ? e.message : '' } };
  }
  return { data: body as T, error: null };
}

/** How long to wait for Auth before the answer is "try again". Without a limit a hanging Auth holds the request until the caller or the platform gives up. */
const AUTH_TIMEOUT_MS = 10_000;

/** Auth could not say who the caller is (an outage, not a refusal). Callers answer 503, never 401. It carries no detail: nothing of the request is in it. */
export class AuthUnavailable extends Error {
  constructor() { super('auth_unavailable'); this.name = 'AuthUnavailable'; }
}

/**
 * Asks Supabase Auth who a session token belongs to. Auth verifies the signature, expiry and session; this function never decodes the
 * token. Returns the user id only (never user_metadata), or null when Auth refuses the token (a 4xx other than 408 and 429, or a user with no
 * id or an anonymous one). Throws AuthUnavailable for anything else: a 5xx, 408, 429, no connection, no answer in time or an unreadable answer.
 */
export async function userIdOf(accessToken: string): Promise<string | null> {
  const { url, key } = runtime();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), AUTH_TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, authorization: `Bearer ${accessToken}` }, signal: abort.signal });
    if (!res.ok) {
      await res.body?.cancel();
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) return null;
      throw new AuthUnavailable();
    }
    const u = (await res.json()) as { id?: unknown; is_anonymous?: unknown } | null;
    return typeof u?.id === 'string' && u.id !== '' && u.is_anonymous !== true ? u.id : null;
  } catch {
    throw new AuthUnavailable();
  } finally {
    clearTimeout(timer);
  }
}
