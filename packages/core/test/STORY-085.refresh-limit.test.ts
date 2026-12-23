// STORY-085: a token refresh that gets no answer is given up after 15 s and reads as "no connection", never as a refusal. Giving up makes a late answer possible: it must never put a session back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from '../src/backend-api.ts';
import { createSessionManager, type RefreshResult, type Session } from '../src/session.ts';

const old: Session = { accessToken: 'a0', refreshToken: 'r0', expiresAt: 0 };
const next: Session = { accessToken: 'a1', refreshToken: 'r1', expiresAt: 4_000_000_000 };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function world(o: { refresh?: (rt: string) => Promise<RefreshResult>; revoke?: () => Promise<void> } = {}) {
  let stored: Session | null = old;
  let answer!: (r: RefreshResult) => void;
  const sent: string[] = [];
  const wipe = vi.fn(async () => {});
  const manager = createSessionManager({
    store: { load: async () => stored, save: async (s) => { stored = s; }, clear: async () => { stored = null; } },
    refresh: o.refresh ?? ((rt) => { sent.push(rt); return new Promise((r) => { answer = r; }); }),
    revoke: o.revoke ?? (async () => {}), wipeCache: wipe, now: () => 1_000_000,
  });
  return { manager, sent, wipe, answer: (r: RefreshResult) => answer(r), stored: () => stored, put: (s: Session | null) => { stored = s; } };
}
const tick = () => vi.advanceTimersByTimeAsync(0);

describe('STORY-085 the refresh limit', () => {
  it('STORY-085 a refresh with no answer ends after 15 s as "network"; a sign-in is not limited', async () => {
    const fetchFn = (() => new Promise<Response>(() => {})) as unknown as typeof fetch;
    const backend = createBackend({ url: 'https://x.test', publishableKey: 'k', fetchFn });
    let got: unknown = 'waiting';
    void backend.refresh('r0').then((r) => { got = r; });
    let signedIn: unknown = 'waiting';
    void backend.signInWithIdToken({ token: 't', nonce: 'n' }).then((r) => { signedIn = r; }, (e) => { signedIn = e; });
    await vi.advanceTimersByTimeAsync(14_999);
    expect(got).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(got).toEqual({ ok: false, reason: 'network' });
    expect(signedIn).toBe('waiting');
  });
  it('STORY-085 a timed-out refresh keeps the session, and the next call sends the same token', async () => {
    const sent: unknown[] = [];
    const fetchFn = ((_u: string, init: RequestInit) => { sent.push(JSON.parse(init.body as string)); return new Promise<Response>(() => {}); }) as unknown as typeof fetch;
    const backend = createBackend({ url: 'https://x.test', publishableKey: 'k', fetchFn });
    const w = world({ refresh: (rt) => backend.refresh(rt) });
    for (let k = 0; k < 2; k++) {
      const got = w.manager.getAccessToken();
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await got).toBeNull();
    }
    expect(sent).toEqual([{ refresh_token: 'r0' }, { refresh_token: 'r0' }]);
    expect(w.stored()).toEqual(old);
    expect(w.manager.state()).toBe('signed_in');
    expect(w.wipe).not.toHaveBeenCalled();
  });
});

describe('STORY-085 a late answer', () => {
  it('STORY-085 after sign-out it stores nothing and leaves the app signed out', async () => {
    const w = world({ revoke: () => new Promise<void>(() => {}) });
    const first = w.manager.getAccessToken();
    await tick();
    const out = w.manager.signOut();
    await vi.advanceTimersByTimeAsync(10_000);
    await out;
    w.answer({ ok: true, session: next });
    expect(await first).toBeNull();
    expect(w.stored()).toBeNull();
    expect(w.manager.state()).toBe('signed_out');
  });
  it.each([['success', { ok: true, session: next }], ['refusal', { ok: false, reason: 'invalid' }]] as const)('STORY-085 after another account signed in, a late %s changes nothing of theirs', async (_n, late) => {
    const w = world();
    const theirs: Session = { accessToken: 'b0', refreshToken: 'q0', expiresAt: 4_000_000_000 };
    const first = w.manager.getAccessToken();
    await tick();
    w.put(theirs);
    w.answer(late);
    expect(await first).toBeNull();
    expect(w.stored()).toEqual(theirs);
    expect(w.wipe).not.toHaveBeenCalled();
    expect(await w.manager.getAccessToken()).toBe('b0');
  });
  it('STORY-085 the same new token already stored by another tab is a success', async () => {
    const w = world();
    const first = w.manager.getAccessToken();
    await tick();
    w.put(next);
    w.answer({ ok: true, session: next });
    expect(await first).toBe('a1');
  });
});

describe('STORY-085 sign-out does not wait long', () => {
  it('STORY-085 an expired token and a refresh with no answer: the device is wiped after 10 s at most', async () => {
    const w: ReturnType<typeof world> = world({ revoke: async () => { await w.manager.getAccessToken(); } });
    let done = false;
    void w.manager.signOut().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(9_999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(w.wipe).toHaveBeenCalledTimes(1);
    expect(w.stored()).toBeNull();
  });
});
