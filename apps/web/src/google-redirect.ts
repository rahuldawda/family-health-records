// Production Google sign-in for the web: the OpenID Connect implicit redirect (response_type=id_token). No Google script is loaded, so
// the strict CSP (script-src 'self') and the "no third-party script" rule hold, and the privacy and deletion pages never contact
// Google: nothing leaves this origin until the person presses "Continue with Google".
//
// UNVERIFIED (Google's pages were not reachable on 19 Dec 2026): that Google still serves id_token responses to a Web client at the
// endpoint below, the exact parameters, and that the redirect URI must be registered with the OAuth client (an owner action,
// RELEASE_GATES G17). The owner's manual sign-in each release is what proves it (OD-019).
//
// The raw nonce, the state and what the person was doing wait in sessionStorage for the seconds of the round trip and are removed the
// moment the page comes back (takeGoogleReturn). For a join, "what the person was doing" includes the invite token.
import { newNonce, type ConsentResult, type GooglePort, type GoogleResult } from '@fhr/core';

const KEY = 'fhr.google';
const ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';

export type Intent = { kind: 'signin' } | { kind: 'join'; inviteToken: string; consent: ConsentResult };
interface Pending { state: string; raw: string; intent: Intent }
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export function buildGoogleAuthUrl(i: { clientId: string; redirectUri: string; hashedNonce: string; state: string }): string {
  const q = new URLSearchParams({
    client_id: i.clientId, redirect_uri: i.redirectUri, response_type: 'id_token', scope: 'openid email profile',
    nonce: i.hashedNonce, state: i.state, prompt: 'select_account',
  });
  return `${ENDPOINT}?${q.toString()}`;
}

export type GoogleReturn = { kind: 'token'; idToken: string; raw: string; intent: Intent } | { kind: 'cancelled'; intent: Intent };

/** Reads the fragment of a returning page. Null when this is not a Google return or the state does not match. */
export function takeGoogleReturn(hash: string, store: Store): GoogleReturn | null {
  const p = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const state = p.get('state');
  if (!state || (!p.get('id_token') && !p.get('error'))) return null;
  let pending: Pending | null;
  try { pending = JSON.parse(store.getItem(KEY) ?? 'null') as Pending | null; } catch { pending = null; }
  store.removeItem(KEY);
  if (!pending || pending.state !== state) return null;
  const idToken = p.get('id_token');
  return idToken ? { kind: 'token', idToken, raw: pending.raw, intent: pending.intent } : { kind: 'cancelled', intent: pending.intent };
}

/** A port that hands out the token the page came back with. */
export function portFromReturn(r: GoogleReturn): GooglePort {
  return { getIdToken: async (): Promise<GoogleResult> => (r.kind === 'token' ? { ok: true, idToken: r.idToken, nonce: r.raw } : { ok: false, reason: 'cancelled' }) };
}

export function createRedirectGoogle(o: { clientId: string; redirectUri: string; store: Store; navigate: (url: string) => void }) {
  return {
    forIntent(intent: Intent): GooglePort {
      return {
        async getIdToken(): Promise<GoogleResult> {
          if (!o.clientId) return { ok: false, reason: 'failed' };
          let nonce: { raw: string; hashed: string };
          let state: string;
          try { nonce = await newNonce(); state = (await newNonce()).raw; } catch { return { ok: false, reason: 'failed' }; }
          const pending: Pending = { state, raw: nonce.raw, intent };
          o.store.setItem(KEY, JSON.stringify(pending));
          o.navigate(buildGoogleAuthUrl({ clientId: o.clientId, redirectUri: o.redirectUri, hashedNonce: nonce.hashed, state }));
          // The page is leaving for Google; this attempt finishes in takeGoogleReturn after the redirect back.
          return new Promise<GoogleResult>(() => {});
        },
      };
    },
  };
}
