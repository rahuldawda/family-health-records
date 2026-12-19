// Shared helpers for the ops Edge Functions. Responses carry codes only: never a record, a secret or a stack trace.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.1';

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const unauthorized = (): Response => json(401, { error: 'unauthorized' });
export const badRequest = (): Response => json(400, { error: 'bad_request' });
export const methodNotAllowed = (): Response => json(405, { error: 'method_not_allowed' });
export const serverError = (): Response => json(500, { error: 'server_error' });

const encoder = new TextEncoder();

// Constant-time comparison of two secrets. Both sides are hashed first so the work does not depend on
// their lengths, then the digests are compared without an early exit. An empty expected secret never matches.
export async function secretMatches(provided: string | null, expected: string | undefined): Promise<boolean> {
  if (!expected || !provided) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// Checks the named header against the named environment variable. Call this before reading the body or
// touching the database.
export const hasSecret = (req: Request, header: 'x-job-secret' | 'x-watchdog-secret', envName: 'JOB_SECRET' | 'WATCHDOG_SECRET'): Promise<boolean> =>
  secretMatches(req.headers.get(header), Deno.env.get(envName));

// Service-role client from the variables the Supabase runtime provides. Created per request: no session, no storage.
export function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('missing_runtime_env');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
