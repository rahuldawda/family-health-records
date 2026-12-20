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

/**
 * Asks Supabase Auth who a session token belongs to. Auth verifies the signature, expiry and session; this function never decodes the
 * token. Returns the user id only (never user_metadata), or null for any refusal.
 */
export async function userIdOf(accessToken: string): Promise<string | null> {
  const { url, key } = runtime();
  const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return null;
  const u = (await res.json().catch(() => null)) as { id?: unknown; is_anonymous?: unknown } | null;
  return typeof u?.id === 'string' && u.id !== '' && u.is_anonymous !== true ? u.id : null;
}
