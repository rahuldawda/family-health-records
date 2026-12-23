// The apps' network client (web and mobile; fetch is injected): Supabase Auth (token, logout), the three Edge Functions and one read of the caller's own consent
// record. Plain fetch, so the only origins contacted are our own and the Supabase project (strict CSP connect-src). The invite token
// travels only in a POST body to /functions/v1/*; no request carries a cookie or a referrer. Nothing here logs.
import { apiFetch } from './api-fetch.ts';
import type { ConsentResult } from './consent-flow.ts';
import { NO_ANSWER, type BackendResult } from './join-invite.ts';
import type { RefreshResult, Session } from './session.ts';
import type { AuthResult } from './signin.ts';

export interface BackendOptions { url: string; publishableKey: string; fetchFn?: typeof fetch; nowSeconds?: () => number; /** How long a read may go unanswered (api-fetch.ts); default READ_TIMEOUT_MS. */ readTimeoutMs?: number }
export type PreviewResult =
  | { ok: true; familyName: string; inviterFirstName: string; memberCount: number }
  | { ok: false; code: 'invite_unusable' | 'rate_limited' };
export interface ConsentRecord { textVersion: string; grantedAt: string }
/** STORY-067: how long redeem-invite, and the membership question after a lost answer, may take before they count as unanswered. */
export const REDEEM_TIMEOUT_MS = 20_000;
export const MEMBER_CHECK_TIMEOUT_MS = 10_000;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export function createBackend(o: BackendOptions) {
  // Strip trailing slashes without a regex (CodeQL js/polynomial-redos on /\/+$/).
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = apiFetch(o);
  const nowSeconds = o.nowSeconds ?? (() => Math.floor(Date.now() / 1000));

  /** `timeoutMs` aborts the request, headers or body: it then throws like a network failure. */
  async function call(method: 'GET' | 'POST', path: string, body?: unknown, bearer?: string, timeoutMs?: number): Promise<{ status: number; ok: boolean; json: unknown }> {
    const headers: Record<string, string> = { apikey: o.publishableKey };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (bearer) headers['authorization'] = `Bearer ${bearer}`;
    const stop = timeoutMs ? new AbortController() : null;
    const timer = stop ? setTimeout(() => stop.abort(), timeoutMs) : undefined;
    try {
      const res = await doFetch(`${base}${path}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', ...(stop ? { signal: stop.signal } : {}),
      });
      let json: unknown = null;
      try { json = await res.json(); } catch (e) { if (stop?.signal.aborted) throw e; /* else an empty or non-JSON body */ }
      return { status: res.status, ok: res.ok, json };
    } finally { clearTimeout(timer); }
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
    /** STORY-067: only `{ok: true}` is a join and only a 4xx with our function's own code is a refusal. Anything else (a 5xx, a gateway, a captive portal) does not say what
     *  the server did: the code is NO_ANSWER. A network failure or the time limit throws. */
    async redeemInvite(accessToken: string, i: { token: string; consent: ConsentResult; method: 'button' }): Promise<BackendResult> {
      const r = await call('POST', '/functions/v1/redeem-invite', { token: i.token, consent: i.consent, method: i.method }, accessToken, REDEEM_TIMEOUT_MS);
      const j = isRecord(r.json) ? r.json : {};
      if (r.ok && j.ok === true) return { ok: true };
      return { ok: false, status: r.status, code: r.status >= 400 && r.status < 500 && str(j.error) ? str(j.error) : NO_ANSWER };
    },
    /** STORY-067: the about-you read, used to learn whether a join whose answer was lost went through: get-about-you answers 200 only for an account with a membership and its own
     *  profile. True only for a readable yes; a refusal, no answer or anything else is false. */
    async isMember(accessToken: string): Promise<boolean> {
      try {
        const r = await call('POST', '/functions/v1/get-about-you', {}, accessToken, MEMBER_CHECK_TIMEOUT_MS);
        return r.status === 200 && isRecord(r.json) && typeof r.json.confirmed === 'boolean';
      } catch { return false; }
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
