// Shared by invite-preview, prepare-invite and redeem-invite. Responses carry fixed codes only; nothing here logs, and no request
// value (token, ID token, nonce, address, email) is ever written anywhere unhashed.
import { rpc } from './rest.ts';

// The callers are the app's web origin and the Android app, with bearer tokens in headers (no cookies), so any origin may read the answer.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
};

export const reply = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });
export const fail = (status: number, code: string): Response => reply(status, { error: code });
export const preflight = (): Response => new Response(null, { status: 204, headers: CORS });

const enc = new TextEncoder();
const hex = (b: ArrayBuffer): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

/** An invite token is 32 random bytes, base64url: exactly 43 characters (THREAT_MODEL 6.2). */
export const isTokenShape = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);

/** SHA-256 of the UTF-8 token, as the `\x...` text PostgREST accepts for a bytea argument. */
export async function tokenHashArg(token: string): Promise<string> {
  return `\\x${hex(await crypto.subtle.digest('SHA-256', enc.encode(token)))}`;
}

/** HMAC-SHA256 keyed with RATE_LIMIT_HMAC_KEY (never stored, never sent anywhere): the stored rate-limit key identifies nobody. */
async function rateKey(kind: string, value: string): Promise<string> {
  // a dedicated function secret (RATE_LIMIT_HMAC_KEY), not the service role key; without it the functions fail closed (503)
  const secret = Deno.env.get('RATE_LIMIT_HMAC_KEY');
  if (!secret || secret.length < 32) throw new Error('rate_limit_key_missing');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `\\x${hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${kind}\u0000${value}`)))}`;
}

/**
 * R13: the keyed hash that binds a handover invite to one email. HMAC-SHA256(RATE_LIMIT_HMAC_KEY, 'handover-email:' || lower(trim(email))), as the
 * `\x...` text PostgREST accepts for a bytea. The email itself is never stored or logged. Fails closed (throws rate_limit_key_missing, 503) without the key.
 */
export async function handoverEmailHmac(email: string): Promise<string> {
  const secret = Deno.env.get('RATE_LIMIT_HMAC_KEY');
  if (!secret || secret.length < 32) throw new Error('rate_limit_key_missing');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `\\x${hex(await crypto.subtle.sign('HMAC', key, enc.encode(`handover-email:${email.trim().toLowerCase()}`)))}`;
}

/**
 * The caller's address as the platform reports it. UNVERIFIED on the hosted platform: which header the gateway sets and trusts
 * (checked on 19 Dec 2026 only against the local stack). The last X-Forwarded-For entry is the one our own proxy appended; the first
 * is client-controlled. The per-token and per-subject limits still hold if an attacker varies this value.
 */
export function clientAddress(req: Request): string {
  const direct = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip');
  if (direct) return direct.trim();
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',').pop()!.trim();
  return 'unknown';
}

/** true = within the limit. A failure to count is treated as over the limit (fail closed). */
export async function withinLimit(kind: string, value: string, limit: number, windowSeconds = 3600): Promise<boolean> {
  const { data, error } = await rpc('rate_limit_hit', { p_key_hash: await rateKey(kind, value), p_limit: limit, p_window_seconds: windowSeconds });
  return !error && data === true;
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v = await req.json();
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The fixed code a database function raised (P0001 with the code as the message), or null for anything else. */
export const dbCode = (error: { code: string; message: string } | null): string | null =>
  error?.code === 'P0001' && typeof error.message === 'string' ? error.message : null;

/** What a thrown error means to the caller: a missing rate-limit key or an unreachable key host is 503, anything else 500. Never echoes the error. */
export const failFromError = (e: unknown): Response =>
  e instanceof Error && (e.message === 'rate_limit_key_missing' || e.message === 'jwks_unavailable') ? fail(503, 'service_unavailable') : fail(500, 'server_error');
