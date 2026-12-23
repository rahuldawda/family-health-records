// STORY-051 AC2, docs/security/STORY-051-offline-start.md: a bare 401 is a question, and only a real refusal removes the stored session or the saved cards.
// End to end over the real auth library, the app's token storage, the request wrappers and the family API; only the network is played.
import { createClient } from '@supabase/supabase-js';
import { accountIdFromToken, createFamilyApi, syncGroupMembership, type KnownGroup } from '@fhr/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askGate, decideStart, forceRefresh, gateOutcome, parseStoredSession } from '../src/offline/start.ts';
import { keepSessionUnlessRefused, withRequestLimit } from '../src/plain-get-fetch.ts';
import { storedSessionKey } from '../src/supabase-auth-options.ts';
import { createSecureTokenStorage } from '../src/token-storage.ts';

const URL_ = 'https://abcdefgh.supabase.test';
const ME = '00000000-0000-4000-8000-000000000001';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const token = (n: number) => `${b64({ alg: 'none' })}.${b64({ sub: ME, n })}.sig`;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const html = (status: number) => new Response('<html>portal</html>', { status, headers: { 'content-type': 'text/html' } });
const renewed = () => json(200, { access_token: token(2), refresh_token: 'r2', expires_in: 3600, expires_at: now() + 3600, token_type: 'bearer', user: { id: ME } });
const gone = (code: string) => () => json(400, { code, message: code });
const down = (): never => { throw new TypeError('Network request failed'); };
const silent = 'silent' as const;

type Play = { refresh: (() => Response) | typeof silent; api: (path: string, bearer: string) => Response };
/** The phone with a stored session that expires `exp` seconds from now. */
async function phone(play: Play, exp = 1800) {
  const net = ((input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (!url.includes('/auth/v1/token')) return Promise.resolve().then(() => play.api(url.slice(URL_.length), String((init?.headers as Record<string, string>).authorization).slice(7)));
    const r = play.refresh;
    if (r === silent) return new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); });
    return Promise.resolve().then(r);
  }) as typeof fetch;
  const secure = new Map<string, string>();
  const storage = createSecureTokenStorage({ getItemAsync: async (k) => secure.get(k) ?? null, setItemAsync: async (k, v) => { secure.set(k, v); }, deleteItemAsync: async (k) => { secure.delete(k); } });
  const key = storedSessionKey(URL_);
  await storage.setItem(key, JSON.stringify({ access_token: token(1), refresh_token: 'r1', expires_at: now() + exp, expires_in: 3600, token_type: 'bearer', user: { id: ME } }));
  const client = createClient(URL_, 'publishable', { auth: { storage, storageKey: key, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: withRequestLimit(keepSessionUnlessRefused(net), 10_000) } });
  const api = createFamilyApi({ url: URL_, publishableKey: 'publishable', fetchFn: net });
  const access = async () => (await client.auth.getSession()).data.session?.access_token ?? '';
  const refresh = () => forceRefresh(() => client.auth.refreshSession());
  const stored = async () => parseStoredSession(await storage.getItem(key), accountIdFromToken);
  return {
    stored,
    deletion: () => askGate(async () => api.gateDeletionStatus(await access()), refresh),
    about: () => askGate(async () => api.gateAboutYou(await access()), refresh),
    start: () => decideStart({ readStored: stored, liveSession: async () => !!(await client.auth.getSession()).data.session, phoneOnline: async () => true, now: () => Date.now() }),
    /** The membership sync, as AppRoot wires it. */
    async group() {
      const calls: string[] = [];
      let known: KnownGroup | null = { accountId: ME, groupId: 'g1', since: '2026-12-01T00:00:00Z' };
      const outcome = await syncGroupMembership({
        load: async () => known, save: async (k) => { known = k; }, clear: async () => { calls.push('wipe'); known = null; },
        accountId: async () => ME, refreshSession: refresh, signOut: async () => { calls.push('signOut'); }, now: () => '2026-12-23T00:00:00Z',
        readState: async () => { const r = await api.loadGroupState(await access()); if (!r.ok) throw Object.assign(new Error('not read'), { status: r.status }); return r.state; },
      });
      return { outcome, calls };
    },
  };
}
async function run<T>(p: Promise<T>): Promise<T> { await vi.advanceTimersByTimeAsync(120_000); return p; }
const cards = (answer: 'answered' | 'no_answer' | 'refused' | 'unauthorized') => gateOutcome({ answer, phoneOnline: true, savedCopy: 'ready' });

/** What our functions say on any failed call to Auth (`userIdOf`), and what the database says about a token it will not take. */
const functions401 = () => json(401, { error: 'unauthorized' });
const database401 = () => json(401, { code: 'PGRST303', details: null, hint: null, message: 'JWT expired' });
const all401 = (path: string) => (path.startsWith('/rest/') ? database401() : functions401());

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const NO_ANSWER: [string, Play['refresh']][] = [
  ['a network error', down], ['nothing within the limit', silent], ['500', () => json(500, {})], ['503', () => json(503, {})],
  ['429', () => json(429, { code: 'over_request_rate_limit', message: 'x' })], ['a portal page, 200', () => html(200)], ['a portal page, 403', () => html(403)],
  ['a gateway 401', () => json(401, { message: 'Invalid API key' })], ['200 without a session', () => json(200, {})], ['408', () => html(408)],
];

describe('STORY-051 T9 an Auth outage: our functions say 401 and Auth cannot renew the session', () => {
  it.each(NO_ANSWER)('STORY-051 the refresh meets %s: no answer, the saved copy opens and the session stays', async (_name, refresh) => {
    const p = await phone({ refresh, api: (path) => (path.startsWith('/functions/') ? functions401() : json(200, { state: 'none' })) });
    const about = await run(p.about());
    expect(about.answer).toBe('no_answer');
    expect(cards(about.answer)).toBe('saved_copy');
    expect(await p.stored()).not.toBeNull();
  });
});

describe('STORY-051 an expired token: a failed refresh that is not a refusal never ends in a wipe at app start', () => {
  it.each(NO_ANSWER)('STORY-051 the refresh meets %s: the saved copy, and the stored session stays', async (_name, refresh) => {
    const p = await phone({ refresh, api: down }, -60);
    expect(await run(p.start())).toEqual({ mode: 'saved_copy', accountId: ME });
    expect(await p.stored()).not.toBeNull();
  });
});

describe('STORY-051 T1 a 401 that the refresh confirms', () => {
  for (const code of ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'user_banned']) {
    for (const exp of [1800, 30]) {
      it(`STORY-051 Auth answers ${code} (token expiring in ${exp} s): refused`, async () => {
        const p = await phone({ refresh: gone(code), api: all401 }, exp);
        const answer = (await run(p.deletion())).answer;
        expect(answer).toBe('refused');
        expect(cards(answer)).toBe('refused');
      });
    }
  }
});

describe('STORY-051 a 401 after which the session is renewed', () => {
  it('STORY-051 a phone clock behind: the second read, with the new token, is the answer', async () => {
    const p = await phone({ refresh: renewed, api: (_path, bearer) => (bearer === token(1) ? database401() : json(200, { state: 'none' })) });
    expect(await run(p.deletion())).toMatchObject({ answer: 'answered', status: { state: 'none' } });
  });
  it('STORY-051 T9 still 401 in our own shape: no answer, the copy is kept', async () => {
    const p = await phone({ refresh: renewed, api: all401 });
    expect((await run(p.about())).answer).toBe('no_answer');
  });
  it('STORY-051 T3 a 401 or 403 that is not our shape asks for no refresh and is no answer', async () => {
    for (const status of [401, 403]) {
      const p = await phone({ refresh: () => { throw new Error('must not refresh'); }, api: () => html(status) });
      expect((await run(p.about())).answer).toBe('no_answer');
      expect((await run(p.deletion())).answer).toBe('no_answer');
    }
  });
});

describe('STORY-051 the membership read (STORY-069 AC2): a wipe only once confirmed', () => {
  it.each(NO_ANSWER)('STORY-051 401 and the refresh meets %s: offline, nothing wiped', async (_name, refresh) => {
    const p = await phone({ refresh, api: () => database401() });
    expect(await run(p.group())).toEqual({ outcome: 'offline', calls: [] });
  });
  it('STORY-051 401 that is not the database\'s own error: offline, nothing wiped', async () => {
    for (const status of [401, 403]) {
      const p = await phone({ refresh: gone('session_not_found'), api: () => html(status) });
      expect(await run(p.group())).toEqual({ outcome: 'offline', calls: [] });
    }
  });
  it('STORY-051 401, a renewed session and a good second read: still a member', async () => {
    const p = await phone({ refresh: renewed, api: (path, bearer) => (bearer === token(1) ? database401() : json(200, path.includes('memberships') ? [{ group_id: 'g1' }] : [])) });
    expect(await run(p.group())).toEqual({ outcome: 'ok', calls: [] });
  });
  it('STORY-051 401 and the session is gone: wiped and signed out', async () => {
    const p = await phone({ refresh: gone('session_not_found'), api: () => database401() });
    expect(await run(p.group())).toEqual({ outcome: 'removed', calls: ['wipe', 'signOut'] });
  });
  it('STORY-051 a member who was removed (a valid session, another family now): wiped and signed out, without a refresh', async () => {
    const p = await phone({ refresh: () => { throw new Error('must not refresh'); }, api: (path) => json(200, path.includes('memberships') ? [{ group_id: 'g2' }] : []) });
    expect(await run(p.group())).toEqual({ outcome: 'removed', calls: ['wipe', 'signOut'] });
  });
});
