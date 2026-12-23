// STORY-085: the phone gives a token refresh 15 s per attempt. The auth library (auth-js 2.120.1) then retries, answers "no session" and waits before it asks again; the stored session stays and nobody is
// signed out. "No session" is therefore never read as signed out.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limitRefresh } from '@fhr/core';

beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
afterEach(() => { vi.useRealTimers(); vi.doUnmock('@supabase/supabase-js'); vi.resetModules(); });

const KEY = 'sb-x-auth-token';
const EXPIRED = JSON.stringify({ access_token: 'a0', refresh_token: 'r0', token_type: 'bearer', expires_in: 3600, expires_at: 1_700_000_000, user: { id: 'u' } });
const hanging = () => {
  const asked: string[] = [];
  const fetchFn = ((url: string, init?: RequestInit) => { asked.push(String(url)); return new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); }); }) as unknown as typeof fetch;
  return { asked, fetchFn };
};

describe('STORY-085 a refresh with no answer on the phone', () => {
  it('STORY-085 the library keeps the session, signs nobody out, answers "no session" and does not ask again for a while', async () => {
    const net = hanging();
    const store = new Map([[KEY, EXPIRED]]);
    const client = createClient('http://x.test', 'k', { auth: { storage: { getItem: async (k) => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); }, removeItem: async (k) => { store.delete(k); } }, autoRefreshToken: false, persistSession: true, detectSessionInUrl: false }, global: { fetch: limitRefresh(net.fetchFn) } });
    const events: string[] = [];
    client.auth.onAuthStateChange((e) => { events.push(e); });
    let got: { data: { session: unknown } } | null = null;
    void client.auth.getSession().then((r) => { got = r; });
    await vi.advanceTimersByTimeAsync(14_000);
    expect(got).toBeNull();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(got!.data.session).toBeNull();
    expect(store.get(KEY)).toBe(EXPIRED);
    expect(events).not.toContain('SIGNED_OUT');
    const before = net.asked.length;
    let again: { data: { session: unknown } } | null = null;
    void client.auth.getSession().then((r) => { again = r; });
    await vi.advanceTimersByTimeAsync(100);
    expect(again!.data.session).toBeNull();
    expect(net.asked.length).toBe(before);
    expect(store.get(KEY)).toBe(EXPIRED);
  });
  it('STORY-085 supabase.ts limits the refresh request, and only that one', async () => {
    const create = vi.fn(() => ({ auth: {} }));
    vi.resetModules();
    vi.doMock('@supabase/supabase-js', () => ({ createClient: create }));
    vi.doMock('expo-secure-store', () => ({ setItemAsync: async () => {}, getItemAsync: async () => null, deleteItemAsync: async () => {} }));
    vi.stubGlobal('fetch', hanging().fetchFn);
    await import('../src/supabase.ts');
    const { global } = (create.mock.calls[0] as unknown as [string, string, { global: { fetch: typeof fetch } }])[2];
    const done: string[] = [];
    const ask = (name: string, path: string) => { void global.fetch(`http://x.test${path}`, { method: 'POST' }).catch(() => { done.push(name); }); };
    ask('refresh', '/auth/v1/token?grant_type=refresh_token');
    ask('sign-in', '/auth/v1/token?grant_type=id_token');
    ask('rest', '/rest/v1/profiles');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(done).toEqual(['refresh']);
    vi.unstubAllGlobals();
  });
  it('STORY-085 the group check with no token asks nothing: a 401 for it would read as a removal and wipe the phone', () => {
    const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/readState: async \(\) => \{\s*const token = await accessToken\(\);\s*if \(!token\) throw new Error\('no session'\);[^\n]*\n\s*const r = await familyApi\.loadGroupState\(token\);/);
  });
});
