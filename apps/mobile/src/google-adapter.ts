// Mobile Google adapter (STORY-085, THREAT_MODEL F6 / security addendum 5; SLICE2_ACCEPTANCE 3.4).
// Per attempt: a new CSPRNG raw nonce (16 bytes, base64url = 22 characters, 128 bits). Google gets sha256hex(raw); the caller gets the raw
// nonce with the ID token, because Supabase Auth hashes the nonce it is sent and compares it with the token's claim (GoTrue token_oidc.go:302-304,
// the spike's citation). The raw nonce is never logged.
//
// NOTE for the team lead: packages/core/src/google-nonce.ts (`newNonce`, `getGoogleIdToken`) does not exist at d7d2172, and @fhr/mobile does not
// depend on @fhr/core, so this file carries the same few lines. Replace the body with a call to core once it lands.

export type GoogleResult =
  | { ok: true; idToken: string; nonce: string }
  | { ok: false; reason: 'cancelled' | 'no_network' | 'no_account' | 'failed' };

export interface GoogleAdapterOptions {
  /** The platform call: shows Google's account chooser, nonce = the HASH. Rejects with Error('cancelled') when the user backs out. */
  requestIdToken(hashedNonce: string): Promise<string>;
  log?(event: string): void;
  /** Defaults to globalThis.crypto. The app passes expo-crypto-backed versions (src/google.ts). */
  randomBytes?(n: number): Promise<Uint8Array>;
  sha256Hex?(input: string): Promise<string>;
}

const b64url = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const defaultRandom = async (n: number) => {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) throw new Error('no_csprng'); // never fall back to Math.random
  return c.getRandomValues(new Uint8Array(n));
};

const defaultSha256Hex = async (s: string) => {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error('no_sha256');
  const d = new Uint8Array(await c.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
};

export function createGoogleAdapter(o: GoogleAdapterOptions): { getIdToken(): Promise<GoogleResult> } {
  const random = o.randomBytes ?? defaultRandom;
  const sha256Hex = o.sha256Hex ?? defaultSha256Hex;
  return {
    async getIdToken() {
      let nonce: string;
      let hashed: string;
      try {
        nonce = b64url(await random(16));
        hashed = await sha256Hex(nonce);
      } catch {
        o.log?.('google_nonce_failed');
        return { ok: false, reason: 'failed' };
      }
      try {
        const idToken = await o.requestIdToken(hashed);
        return { ok: true, idToken, nonce };
      } catch (e) {
        // Only the kind of failure is logged, never a message (it could carry a token or nonce).
        if (e instanceof Error && e.message === 'cancelled') { o.log?.('google_cancelled'); return { ok: false, reason: 'cancelled' }; }
        if (e instanceof TypeError) { o.log?.('google_no_network'); return { ok: false, reason: 'no_network' }; }
        if (e instanceof Error && e.message === 'no_account') { o.log?.('google_no_account'); return { ok: false, reason: 'no_account' }; }
        o.log?.('google_failed');
        return { ok: false, reason: 'failed' };
      }
    },
  };
}
