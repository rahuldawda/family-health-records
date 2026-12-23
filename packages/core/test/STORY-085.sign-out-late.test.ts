// STORY-085 (security SO-1, SO-2): a logout that gets no answer ends at 10 s on the phone, and a refresh that answers after sign-out has its new session revoked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limitRefresh, READ_TIMEOUT_MS } from '../src/api-fetch.ts';
import { createSessionManager, type RefreshResult, type Session } from '../src/session.ts';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('STORY-085 SO-1 the phone logout', () => {
  it('STORY-085 a logout with no answer ends at 10 s', async () => {
    let over = false;
    const silent = (() => new Promise<Response>(() => {})) as unknown as typeof fetch;
    const got = limitRefresh(silent)('https://x.test/auth/v1/logout?scope=local', { method: 'POST' }).catch(() => { over = true; });
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS - 1);
    expect(over).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await got;
    expect(over).toBe(true);
  });
});

describe('STORY-085 SO-2 a refresh that answers after sign-out', () => {
  it.each([['succeeds', true], ['fails', false]])('STORY-085 when it %s, only a new session is revoked', async (_n, ok) => {
    const next: Session = { accessToken: 'a1', refreshToken: 'r1', expiresAt: 4_000_000_000 };
    let stored: Session | null = { accessToken: 'a0', refreshToken: 'r0', expiresAt: 0 };
    let answer!: (r: RefreshResult) => void;
    const revokeLate = vi.fn(async () => {});
    const m = createSessionManager({
      store: { load: async () => stored, save: async (s) => { stored = s; }, clear: async () => { stored = null; } },
      refresh: () => new Promise<RefreshResult>((r) => { answer = r; }),
      revoke: () => new Promise<void>(() => {}), revokeLate, now: () => 1_000, wipeCache: async () => {},
    });
    const first = m.getAccessToken();
    await vi.advanceTimersByTimeAsync(0);
    const out = m.signOut();
    await vi.advanceTimersByTimeAsync(10_000);
    await out;
    answer(ok ? { ok: true, session: next } : { ok: false, reason: 'network' });
    expect(await first).toBeNull();
    if (ok) expect(revokeLate).toHaveBeenCalledWith(next); else expect(revokeLate).not.toHaveBeenCalled();
  });
});
