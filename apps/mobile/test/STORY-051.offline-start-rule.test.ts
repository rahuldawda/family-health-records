// STORY-051 AC2, docs/security/STORY-051-offline-start.md (T1 to T8): which start opens the saved emergency card. The auth library is the real one, over the app's own token storage.
import { createClient } from '@supabase/supabase-js';
import { accountIdFromToken } from '@fhr/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mayEnterOffline, offlineBody, recheckVerdict } from '../src/offline/cold-start.ts';
import { decideStart, gateOutcome, leaveSavedCopy, parseStoredSession } from '../src/offline/start.ts';
import { keepSessionUnlessRefused, withRequestLimit } from '../src/plain-get-fetch.ts';
import { storedSessionKey } from '../src/supabase-auth-options.ts';
import { createSecureTokenStorage } from '../src/token-storage.ts';

const URL_ = 'https://abcdefgh.supabase.test';
const ME = '00000000-0000-4000-8000-000000000001';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const token = (exp: number) => `${b64({ alg: 'none' })}.${b64({ sub: ME, exp })}.sig`;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const noNetwork = async (): Promise<Response> => { throw new TypeError('Network request failed'); };
const silent = ((_u: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); })) as typeof fetch;

/** The phone: secure storage holding a session that expires `exp` seconds from now, and the real client over it. */
async function phone(fetchFn: typeof fetch, exp = -60) {
  const secure = new Map<string, string>();
  const storage = createSecureTokenStorage({ getItemAsync: async (k) => secure.get(k) ?? null, setItemAsync: async (k, v) => { secure.set(k, v); }, deleteItemAsync: async (k) => { secure.delete(k); } });
  const key = storedSessionKey(URL_);
  await storage.setItem(key, JSON.stringify({ access_token: token(now() + exp), refresh_token: 'r1', expires_at: now() + exp, expires_in: 3600, token_type: 'bearer', user: { id: ME } }));
  const client = createClient(URL_, 'publishable', { auth: { storage, storageKey: key, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: withRequestLimit(keepSessionUnlessRefused(fetchFn), 10_000) } });
  const readStored = async () => parseStoredSession(await storage.getItem(key), accountIdFromToken);
  const start = (online: boolean) => decideStart({ readStored, liveSession: async () => !!(await client.auth.getSession()).data.session, phoneOnline: async () => online, now: () => Date.now() });
  return { client, storage, key, readStored, start };
}
async function run<T>(p: Promise<T>, ms = 120_000): Promise<T> { await vi.advanceTimersByTimeAsync(ms); return p; }

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('STORY-051 the stored session', () => {
  it('STORY-051 the storage key is the one the auth library used before, so no one is signed out by the update', () => {
    const c = createClient(URL_, 'k', { auth: { persistSession: false, autoRefreshToken: false } });
    expect(storedSessionKey(URL_)).toBe((c as unknown as { storageKey: string }).storageKey);
  });
  it('STORY-051 anything that is not a whole session counts as none', () => {
    for (const bad of [null, '', '{', 'null', JSON.stringify({ access_token: token(1) }), JSON.stringify({ access_token: 'x', refresh_token: 'r', expires_at: 1 })]) expect(parseStoredSession(bad, accountIdFromToken), String(bad)).toBeNull();
  });
});

describe('STORY-051 start with an expired access token', () => {
  it('STORY-051 no network: the saved copy of the stored account, at once and without a request', async () => {
    const fetchFn = vi.fn(noNetwork);
    const p = await phone(fetchFn as typeof fetch);
    expect(await run(p.start(false), 0)).toEqual({ mode: 'saved_copy', accountId: ME });
  });
  it('STORY-051 T3 a network that does not answer: the saved copy, and the stored session stays', async () => {
    const p = await phone(silent);
    expect(await run(p.start(true))).toEqual({ mode: 'saved_copy', accountId: ME });
    expect(await p.readStored()).not.toBeNull();
  });
  it('STORY-051 T3 a server error or a captive portal page: the saved copy', async () => {
    for (const answer of [() => json(500, {}), () => json(503, {}), () => new Response('<html></html>', { status: 200 })]) {
      const p = await phone((async () => answer()) as typeof fetch);
      expect(await run(p.start(true))).toEqual({ mode: 'saved_copy', accountId: ME });
    }
  });
  it('STORY-051 T1 a refresh the server rejects: signed out and the copy is wiped, never opened', async () => {
    for (const code of ['refresh_token_not_found', 'session_not_found', 'user_banned']) {
      const p = await phone((async () => json(400, { code, error_code: code, msg: code })) as typeof fetch);
      expect(await run(p.start(true)), code).toEqual({ mode: 'signed_out', wipe: true });
      expect(await p.readStored(), code).toBeNull();
    }
  });
  it('STORY-051 a refresh that succeeds is an ordinary sign-in', async () => {
    const p = await phone((async () => json(200, { access_token: token(now() + 3600), refresh_token: 'r2', expires_in: 3600, expires_at: now() + 3600, token_type: 'bearer', user: { id: ME } })) as typeof fetch);
    expect(await run(p.start(true))).toEqual({ mode: 'signed_in' });
  });
  it('STORY-051 storage that cannot be read: signed out, and nothing is wiped on a guess', async () => {
    const r = decideStart({ readStored: async () => { throw new Error('keystore'); }, liveSession: async () => false, phoneOnline: async () => false, now: () => Date.now() });
    expect(await run(r)).toEqual({ mode: 'signed_out', wipe: false });
  });
});

describe('STORY-051 a phone that does not say whether it is connected', () => {
  const stored = async () => ({ accountId: ME, expiresAt: now() - 60 });
  it('STORY-051 the start does not wait for it: after the limit it counts as no answer and the saved copy opens', async () => {
    const r = decideStart({ readStored: stored, liveSession: () => new Promise<boolean>(() => {}), phoneOnline: () => new Promise<boolean>(() => {}), now: () => Date.now() });
    let done: unknown = 'still waiting';
    void r.then((v) => { done = v; });
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).toEqual({ mode: 'saved_copy', accountId: ME });
  });
  it('STORY-051 a check that fails counts the same', async () => {
    const r = decideStart({ readStored: stored, liveSession: async () => false, phoneOnline: async () => { throw new Error('netinfo'); }, now: () => Date.now() });
    expect(await run(r, 0)).toEqual({ mode: 'saved_copy', accountId: ME });
  });
});

describe('STORY-051 gate reads that did not pass (a still-valid token)', () => {
  it('STORY-051 T3 no answer on a phone that says "connected": the saved copy when one exists, else "Try again"', () => {
    expect(gateOutcome({ answer: 'no_answer', phoneOnline: true, savedCopy: 'ready' })).toBe('saved_copy');
    for (const savedCopy of ['empty', 'unavailable', null] as const) expect(gateOutcome({ answer: 'no_answer', phoneOnline: true, savedCopy })).toBe('retry');
    expect(gateOutcome({ answer: 'answered', phoneOnline: true, savedCopy: 'ready' })).toBe('retry');
    expect(mayEnterOffline({ phoneOnline: true, savedCopy: 'ready' })).toBe(false);
  });
  it('STORY-051 T1 a refusal opens nothing, with or without a network', () => {
    for (const phoneOnline of [true, false]) expect(gateOutcome({ answer: 'refused', phoneOnline, savedCopy: 'ready' })).toBe('refused');
  });
  it('STORY-051 T1 a refusal on the re-check is negative, so the copy is wiped', () => {
    expect(recheckVerdict({ status: null, about: null, refused: true })).toBe('negative');
    expect(recheckVerdict({ status: null, about: null, refused: false })).toBe('unknown');
  });
  it('STORY-051 T5 T8 in this mode: the lock first, then only Home and the card', () => {
    expect(offlineBody({ offlineOnly: true, locked: true, screen: 'emergencyWho' })).toBe('lock');
    expect(offlineBody({ offlineOnly: true, locked: false, screen: 'family' })).toBe('home');
  });
});

describe('STORY-051 ending the sign-in in saved-copy mode', () => {
  it('STORY-051 T6 the stored session is gone and sign-in drawn at once, while the library\'s own sign-out still waits', async () => {
    const p = await phone(silent);
    const show = vi.fn();
    await run(leaveSavedCopy({ savedCopyOnly: true, removeStored: () => p.storage.removeItem(p.key), showSignIn: show }), 0);
    expect(show).toHaveBeenCalledTimes(1);
    expect(await p.readStored()).toBeNull();
    await run(p.client.auth.signOut({ scope: 'local' }));
    expect(await p.readStored()).toBeNull();
  });
  it('STORY-051 T6 outside saved-copy mode nothing changes: the ordinary sign-out does it', async () => {
    const remove = vi.fn(); const show = vi.fn();
    await leaveSavedCopy({ savedCopyOnly: false, removeStored: remove, showSignIn: show });
    expect(remove).not.toHaveBeenCalled(); expect(show).not.toHaveBeenCalled();
  });
  it('STORY-051 T7 a refresh still running at sign-out does not bring the session back', async () => {
    let answer: (r: Response) => void = () => {};
    const p = await phone((async () => new Promise<Response>((r) => { answer = r; })) as typeof fetch);
    const pending = p.client.auth.getSession();
    await vi.advanceTimersByTimeAsync(10);
    await p.storage.removeItem(p.key);
    answer(json(200, { access_token: token(now() + 3600), refresh_token: 'r2', expires_in: 3600, expires_at: now() + 3600, token_type: 'bearer', user: { id: ME } }));
    await run(pending);
    expect(await p.readStored()).toBeNull();
  });
});
