// The apps' network client (web and mobile; fetch is injected): Supabase Auth (token, logout), the three Edge Functions and one read of the caller's own consent
// record. Plain fetch, so the only origins contacted are our own and the Supabase project (strict CSP connect-src). The invite token
// travels only in a POST body to /functions/v1/*; no request carries a cookie or a referrer. Nothing here logs.
import { apiFetch } from './api-fetch.ts';
import type { ConsentResult } from './consent-flow.ts';
import type { BackendResult } from './join-invite.ts';
import type { RefreshResult, Session } from './session.ts';
import type { AuthResult } from './signin.ts';

export interface BackendOptions { url: string; publishableKey: string; fetchFn?: typeof fetch; nowSeconds?: () => number; /** How long a read may go unanswered (api-fetch.ts); default READ_TIMEOUT_MS. */ readTimeoutMs?: number }
export type PreviewResult =
  | { ok: true; familyName: string; inviterFirstName: string; memberCount: number }
  | { ok: false; code: 'invite_unusable' | 'rate_limited' };
export interface ConsentRecord { textVersion: string; grantedAt: string }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export function createBackend(o: BackendOptions) {
  // Strip trailing slashes without a regex (CodeQL js/polynomial-redos on /\/+$/).
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = apiFetch(o);
  const nowSeconds = o.nowSeconds ?? (() => Math.floor(Date.now() / 1000));

  async function call(method: 'GET' | 'POST', path: string, body?: unknown, bearer?: string): Promise<{ status: number; ok: boolean; json: unknown }> {
    const headers: Record<string, string> = { apikey: o.publishableKey };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (bearer) headers['authorization'] = `Bearer ${bearer}`;
    const res = await doFetch(`${base}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
    return { status: res.status, ok: res.ok, json };
  }

  function toSession(json: unknown): Session | null {
    if (!isRecord(json)) return null;
    const accessToken = str(json.access_token);
    const refreshToken = str(json.refresh_token);
    if (!accessToken || !refreshToken) return null;
    const expiresAt = typeof json.expires_at === 'number' ? json.expires_at : nowSeconds() + (typeof json.expires_in === 'number' ? json.expires_in : 3600);
    return { accessToken, refreshToken, expiresAt };
  }
  const errorOf = (r: { status: number; json: unknown }) => {
    const j = isRecord(r.json) ? r.json : {};
    return { message: str(j.msg) || str(j.error_description) || str(j.message) || str(j.error), status: r.status };
  };
  const codeOf = (r: { status: number; json: unknown }): BackendResult => ({ ok: false, status: r.status, code: isRecord(r.json) ? str(r.json.error) || 'failed' : 'failed' });

  return {
    /** POST /auth/v1/token?grant_type=id_token (GoTrue v2.199.0). A thrown error means the network failed. */
    async signInWithIdToken(i: { token: string; nonce: string }): Promise<AuthResult & { session?: Session }> {
      const r = await call('POST', '/auth/v1/token?grant_type=id_token', { provider: 'google', id_token: i.token, nonce: i.nonce });
      if (!r.ok) return { ok: false, error: errorOf(r) };
      const session = toSession(r.json);
      return session ? { ok: true, session } : { ok: false, error: { message: 'no_session', status: r.status } };
    },
    /** A refusal (400 to 403) is `invalid`; anything else that is not a success is treated as a network problem and keeps the session. */
    async refresh(refreshToken: string): Promise<RefreshResult> {
      try {
        const r = await call('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: refreshToken });
        if (r.ok) { const session = toSession(r.json); if (session) return { ok: true, session }; return { ok: false, reason: 'network' }; }
        return r.status >= 400 && r.status <= 403 ? { ok: false, reason: 'invalid' } : { ok: false, reason: 'network' };
      } catch { return { ok: false, reason: 'network' }; }
    },
    /** Ends this session on the server (its refresh token stops working). Best effort: the caller swallows failures. */
    async logout(accessToken: string): Promise<void> {
      await call('POST', '/auth/v1/logout?scope=local', {}, accessToken);
    },
    /** The preview with the HTTP status, for the E2E diagnostic line. */
    async invitePreviewDetailed(token: string): Promise<{ result: PreviewResult; status: number }> {
      const r = await call('POST', '/functions/v1/invite-preview', { token });
      if (r.ok && isRecord(r.json)) {
        return { status: r.status, result: { ok: true, familyName: str(r.json.family_name), inviterFirstName: str(r.json.inviter_first_name), memberCount: Number(r.json.member_count) || 0 } };
      }
      return { status: r.status, result: { ok: false, code: r.status === 429 ? 'rate_limited' : 'invite_unusable' } };
    },
    async invitePreview(token: string): Promise<PreviewResult> {
      return (await this.invitePreviewDetailed(token)).result;
    },
    async prepareInvite(i: { token: string; googleIdToken: string; nonce: string }): Promise<BackendResult> {
      const r = await call('POST', '/functions/v1/prepare-invite', { token: i.token, google_id_token: i.googleIdToken, nonce: i.nonce });
      return r.ok ? { ok: true } : codeOf(r);
    },
    async redeemInvite(accessToken: string, i: { token: string; consent: ConsentResult; method: 'button' }): Promise<BackendResult> {
      const r = await call('POST', '/functions/v1/redeem-invite', { token: i.token, consent: i.consent, method: i.method }, accessToken);
      return r.ok ? { ok: true } : codeOf(r);
    },
    /** The caller's own live privacy-notice record (RLS lets a person read only their own rows). */
    async myPrivacyConsent(accessToken: string): Promise<ConsentRecord | null> {
      const q = '/rest/v1/consent_records?select=text_version,granted_at&kind=eq.privacy_notice&withdrawn_at=is.null&order=granted_at.desc&limit=1';
      const r = await call('GET', q, undefined, accessToken);
      if (!r.ok || !Array.isArray(r.json) || !isRecord(r.json[0])) return null;
      return { textVersion: str(r.json[0].text_version), grantedAt: str(r.json[0].granted_at) };
    },
  };
}
export type Backend = ReturnType<typeof createBackend>;
