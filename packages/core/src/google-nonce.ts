// Per-attempt Google nonce (STORY-085, THREAT_MODEL F6). Supabase Auth compares sha256hex(the raw nonce it is sent) with the
// token's `nonce` claim (GoTrue v2.199.0 token_oidc.go:302-304). So Google gets sha256hex(raw), and Auth and prepare-invite get raw.
// The raw nonce and the ID token are never logged. There is no Math.random fallback: without a CSPRNG the attempt fails.
import type { GoogleResult } from './signin.ts';

export type RandomBytes = (n: number) => Uint8Array | Promise<Uint8Array>;
/** SHA-256 as lower-case hex. Injected: WebCrypto on the web, expo-crypto on Android (Hermes has no crypto.subtle). No hand-rolled hash. */
export type Sha256Hex = (input: string) => Promise<string>;
export interface NonceDeps { randomBytes?: RandomBytes; sha256Hex?: Sha256Hex }

const defaultSha256Hex: Sha256Hex = async (input) => {
  const c = (globalThis as { crypto?: { subtle?: { digest(a: string, d: Uint8Array): Promise<ArrayBuffer> } } }).crypto;
  if (!c?.subtle) throw new Error('no_sha256');
  const d = new Uint8Array(await c.subtle.digest('SHA-256', new TextEncoder().encode(input)));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
};
const defaultRandom: RandomBytes = (n) => {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (!c?.getRandomValues) throw new Error('no_csprng');
  return c.getRandomValues(new Uint8Array(n));
};

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function base64url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63]!;
    if (i + 2 < bytes.length) out += B64[n & 63]!;
  }
  return out;
}

/** 32 random bytes (256 bits) as base64url, and its sha256 hex. */
export async function newNonce(deps: NonceDeps = {}): Promise<{ raw: string; hashed: string }> {
  const raw = base64url(await (deps.randomBytes ?? defaultRandom)(32));
  return { raw, hashed: await (deps.sha256Hex ?? defaultSha256Hex)(raw) };
}

export interface GoogleIdTokenOptions extends NonceDeps {
  /** The platform call: shows Google's prompt with the HASHED nonce and resolves to the ID token. */
  requestIdToken(hashedNonce: string): Promise<string>;
  /** Event names only. */
  log?(event: string): void;
}

const isNetworkError = (e: unknown) => e instanceof TypeError || (e instanceof Error && /network|fetch failed|offline/i.test(e.message));

export async function getGoogleIdToken(o: GoogleIdTokenOptions): Promise<GoogleResult> {
  let nonce: { raw: string; hashed: string };
  try { nonce = await newNonce(o); } catch { o.log?.('google.no_csprng'); return { ok: false, reason: 'failed' }; }
  try {
    const idToken = await o.requestIdToken(nonce.hashed);
    o.log?.('google.token_received');
    return { ok: true, idToken, nonce: nonce.raw };
  } catch (e) {
    if (e instanceof Error && e.message === 'cancelled') { o.log?.('google.cancelled'); return { ok: false, reason: 'cancelled' }; }
    if (e instanceof Error && e.message === 'no_account') { o.log?.('google.no_account'); return { ok: false, reason: 'no_account' }; }
    if (isNetworkError(e)) { o.log?.('google.no_network'); return { ok: false, reason: 'no_network' }; }
    o.log?.('google.failed');
    return { ok: false, reason: 'failed' };
  }
}
