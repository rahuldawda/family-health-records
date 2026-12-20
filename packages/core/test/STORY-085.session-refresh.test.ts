// STORY-085 AC4: an expired access token is refreshed silently; if refresh fails the user is sent to sign-in and the
// offline cache is kept until they sign out (STORY-080). Pure logic with injected store, refresh function and clock.
// Refresh tokens are single use (docs/security/THREAT_MODEL.md S6: reuse outside the reuse interval revokes the session),
// so two callers must never trigger two refreshes.
import { describe, expect, it, vi } from 'vitest';
import { createSessionManager, type RefreshResult, type Session } from '../src/session.ts';

const NOW = 1_800_000_000_000; // ms
const sess = (n: number, expiresInS: number): Session => ({ accessToken: `access-${n}`, refreshToken: `refresh-${n}`, expiresAt: Math.floor(NOW / 1000) + expiresInS });

function make(initial: Session | null, refresh: (rt: string) => Promise<RefreshResult>) {
  let saved: Session | null = initial;
  let t = NOW;
  const store = { load: vi.fn(async () => saved), save: vi.fn(async (s: Session) => { saved = s; }), clear: vi.fn(async () => { saved = null; }) };
  const wipeCache = vi.fn(async () => {});
  const logs: string[] = [];
  const revoke = vi.fn(async (_rt: string) => {});
  const m = createSessionManager({ store, refresh: vi.fn(refresh), revoke, now: () => t, wipeCache, log: (e: string) => logs.push(e) });
  return { m, store, wipeCache, revoke, logs, advance: (ms: number) => { t += ms; }, saved: () => saved };
}

describe('STORY-085 silent session refresh', () => {
  it('STORY-085 AC4 a valid access token is returned as is, with no refresh', async () => {
    const refresh = vi.fn(async (): Promise<RefreshResult> => ({ ok: true, session: sess(2, 3600) }));
    const h = make(sess(1, 3000), refresh);
    expect(await h.m.getAccessToken()).toBe('access-1');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('STORY-085 AC4 an expired access token is refreshed, the new session is saved and its token returned', async () => {
    const refresh = vi.fn(async (rt: string): Promise<RefreshResult> => ({ ok: true, session: sess(2, 3600) }));
    const h = make(sess(1, -10), refresh);
    expect(await h.m.getAccessToken()).toBe('access-2');
    expect(refresh).toHaveBeenCalledExactlyOnceWith('refresh-1');
    expect(h.saved()).toEqual(sess(2, 3600));
    expect(h.m.state()).toBe('signed_in');
  });

  it('STORY-085 AC4 a token that expires while the app is open is refreshed on the next use', async () => {
    const refresh = vi.fn(async (): Promise<RefreshResult> => ({ ok: true, session: sess(2, 3600) }));
    const h = make(sess(1, 60), refresh);
    expect(await h.m.getAccessToken()).toBe('access-1');
    h.advance(61_000);
    expect(await h.m.getAccessToken()).toBe('access-2');
  });

  it('STORY-085 AC4 concurrent callers share one refresh (the refresh token is single use)', async () => {
    let release!: (r: RefreshResult) => void;
    const refresh = vi.fn(() => new Promise<RefreshResult>((r) => { release = r; }));
    const h = make(sess(1, -10), refresh);
    const calls = [h.m.getAccessToken(), h.m.getAccessToken(), h.m.getAccessToken()];
    await Promise.resolve();
    release({ ok: true, session: sess(2, 3600) });
    expect(await Promise.all(calls)).toEqual(['access-2', 'access-2', 'access-2']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('STORY-085 AC4 if the server refuses the refresh, the cache is wiped once, the stored session is cleared once and the user is sent to sign-in', async () => {
    const h = make(sess(1, -10), async () => ({ ok: false, reason: 'invalid' }));
    expect(await h.m.getAccessToken()).toBeNull();
    expect(h.m.state()).toBe('needs_sign_in');
    expect(h.wipeCache).toHaveBeenCalledTimes(1);
    expect(h.store.clear).toHaveBeenCalledTimes(1);
    expect(await h.m.getAccessToken()).toBeNull();
    expect(h.wipeCache, 'asking again must not wipe a second time').toHaveBeenCalledTimes(1);
  });

  it('STORY-085 AC4 a network failure is not a sign-out: the session stays, nothing is wiped, and the next try can succeed', async () => {
    const results: RefreshResult[] = [{ ok: false, reason: 'network' }, { ok: true, session: sess(2, 3600) }];
    const h = make(sess(1, -10), async () => results.shift()!);
    expect(await h.m.getAccessToken()).toBeNull();
    expect(h.m.state()).toBe('signed_in');
    expect(h.wipeCache).not.toHaveBeenCalled();
    expect(h.store.clear).not.toHaveBeenCalled();
    expect(await h.m.getAccessToken()).toBe('access-2');
  });

  it('STORY-085 AC4 an explicit sign-out wipes the cache and clears the stored session', async () => {
    const h = make(sess(1, 3000), async () => ({ ok: false, reason: 'invalid' }));
    await h.m.signOut();
    expect(h.wipeCache).toHaveBeenCalledTimes(1);
    expect(h.store.clear).toHaveBeenCalledTimes(1);
    expect(h.m.state()).toBe('signed_out');
    expect(await h.m.getAccessToken()).toBeNull();
  });

  it('STORY-085 M11 sign-out revokes the refresh token on the server with the stored refresh token, before the store is cleared', async () => {
    const order: string[] = [];
    const h = make(sess(1, 3000), async () => ({ ok: false, reason: 'invalid' }));
    h.revoke.mockImplementation(async () => { order.push('revoke'); });
    h.store.clear.mockImplementation(async () => { order.push('clear'); });
    await h.m.signOut();
    expect(h.revoke).toHaveBeenCalledExactlyOnceWith('refresh-1');
    expect(order).toEqual(['revoke', 'clear']);
  });

  it('STORY-085 M11 if revoking fails (offline), sign-out still wipes the cache and clears the session, and resolves', async () => {
    const h = make(sess(1, 3000), async () => ({ ok: false, reason: 'invalid' }));
    h.revoke.mockRejectedValue(new TypeError('fetch failed'));
    await expect(h.m.signOut()).resolves.toBeUndefined();
    expect(h.wipeCache).toHaveBeenCalledTimes(1);
    expect(h.store.clear).toHaveBeenCalledTimes(1);
    expect(h.m.state()).toBe('signed_out');
  });

  it('STORY-085 M11 sign-out with no stored session does not call revoke', async () => {
    const h = make(null, async () => ({ ok: false, reason: 'invalid' }));
    await h.m.signOut();
    expect(h.revoke).not.toHaveBeenCalled();
  });

  it('STORY-085 AC6 no token, refresh token or session JSON is passed to the logger', async () => {
    const h = make(sess(1, -10), async () => ({ ok: true, session: sess(2, 3600) }));
    await h.m.getAccessToken();
    await h.m.signOut();
    const all = h.logs.join('\n');
    for (const secret of ['access-1', 'refresh-1', 'access-2', 'refresh-2']) expect(all).not.toContain(secret);
  });

  it('STORY-085 AC4 with no stored session there is nothing to refresh and the state is signed_out', async () => {
    const refresh = vi.fn();
    const h = make(null, refresh);
    expect(await h.m.getAccessToken()).toBeNull();
    expect(h.m.state()).toBe('signed_out');
    expect(refresh).not.toHaveBeenCalled();
  });
});
