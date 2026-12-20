// Verification of a Google ID token inside an Edge Function: RS256 signature against Google's published keys, then iss, aud,
// exp, email_verified and the nonce. Any problem answers the same (ok: false), so a caller cannot tell which check failed.
// The signing keys come from jwksUrl; the caller decides it (Google's by default). The issuer is always Google's.

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const KEY_CACHE_MS = 60 * 60 * 1000;
const REFETCH_MIN_MS = 60 * 1000;

interface Jwk { kid?: string; kty?: string; alg?: string; use?: string; n?: string; e?: string }
const FAILURE_CACHE_MS = 30 * 1000;
const failedAt = new Map<string, number>();
const keySets = new Map<string, { keys: Jwk[]; fetchedAt: number }>();

const enc = new TextEncoder();
const b64urlToBytes = (s: string): Uint8Array => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const parseJson = (s: string): Record<string, unknown> | null => {
  try {
    const v = JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two strings of any length. */
export function equalConstantTime(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

async function findKey(jwksUrl: string, kid: string, now: number): Promise<Jwk | null> {
  let entry = keySets.get(jwksUrl);
  const fresh = entry && now - entry.fetchedAt < KEY_CACHE_MS;
  const hit = fresh ? entry!.keys.find((k) => k.kid === kid) : undefined;
  if (hit) return hit;
  // unknown kid or stale cache: refetch, but not more than once a minute, so a stream of bad tokens cannot hammer the key host
  if (entry && now - entry.fetchedAt < REFETCH_MIN_MS) return null;
  // a failed fetch is remembered for 30 s, so an outage of the key host is not hammered by every request (callers answer 503)
  const lastFailure = failedAt.get(jwksUrl);
  if (lastFailure !== undefined && now - lastFailure < FAILURE_CACHE_MS) throw new Error('jwks_unavailable');
  let body: { keys?: Jwk[] };
  try {
    const res = await fetch(jwksUrl, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error('bad_status');
    body = (await res.json()) as { keys?: Jwk[] };
  } catch {
    failedAt.set(jwksUrl, now);
    throw new Error('jwks_unavailable');
  }
  failedAt.delete(jwksUrl);
  entry = { keys: Array.isArray(body.keys) ? body.keys : [], fetchedAt: now };
  keySets.set(jwksUrl, entry);
  return entry.keys.find((k) => k.kid === kid) ?? null;
}

export interface VerifiedIdToken { sub: string; email: string; name: string | null }

/**
 * ok: false covers every problem with the token (shape, signature, iss, aud, exp, email_verified, nonce).
 * Throws only when the signing keys cannot be fetched (the caller answers 503, not 401).
 * `rawNonce` is what the app sent; Google and Auth carry sha256hex(raw) in the token (GoTrue token_oidc.go:302-304).
 * A token with no nonce claim, or a request with no nonce, is refused: Auth would accept that, so this is the only enforcement.
 */
export async function verifyGoogleIdToken(
  jwt: string,
  o: { audience: string; rawNonce: string; jwksUrl: string; nowMs?: number },
): Promise<{ ok: true; token: VerifiedIdToken } | { ok: false }> {
  const nowMs = o.nowMs ?? Date.now();
  const parts = jwt.split('.');
  if (parts.length !== 3 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) return { ok: false };
  const header = parseJson(parts[0]!);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') return { ok: false };

  const jwk = await findKey(o.jwksUrl, header.kid, nowMs);
  if (!jwk || jwk.kty !== 'RSA' || !jwk.n || !jwk.e) return { ok: false };
  if (!((!jwk.alg || jwk.alg === 'RS256') && (!jwk.use || jwk.use === 'sig'))) return { ok: false };
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]!), enc.encode(`${parts[0]}.${parts[1]}`)))) return { ok: false };
  } catch {
    return { ok: false };
  }

  const c = parseJson(parts[1]!);
  if (!c) return { ok: false };
  if (typeof c.iss !== 'string' || !ISSUERS.has(c.iss)) return { ok: false };
  if (typeof c.aud !== 'string' || !o.audience || !equalConstantTime(c.aud, o.audience)) return { ok: false };
  if (typeof c.exp !== 'number' || c.exp * 1000 <= nowMs) return { ok: false };
  if (typeof c.sub !== 'string' || c.sub === '') return { ok: false };
  if (typeof c.email !== 'string' || c.email === '' || (c.email_verified !== true && c.email_verified !== 'true')) return { ok: false };
  if (typeof c.nonce !== 'string' || c.nonce === '' || !o.rawNonce) return { ok: false };
  if (!equalConstantTime(c.nonce, await sha256Hex(o.rawNonce))) return { ok: false };

  return { ok: true, token: { sub: c.sub, email: c.email.toLowerCase(), name: typeof c.name === 'string' && c.name.trim() !== '' ? c.name : null } };
}
