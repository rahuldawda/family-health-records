// STORY-085 AC6 and SR-11/SR-12: auth tokens live in the Keystore-backed secure store, never in AsyncStorage, never in the
// device backup, never logged. The fake secure store enforces two limits that expo-secure-store is believed to have and
// that are UNVERIFIED here (docs.expo.dev not reachable): a value over 2048 bytes is refused, and keys may only contain
// letters, digits, ".", "-" and "_". The adapter must cope with both, which is the safe way to code against an unconfirmed limit.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getConfig } from '@expo/config';
import { describe, expect, it, vi } from 'vitest';
import { createSecureTokenStorage } from '../src/token-storage.ts';
import { createAuthOptions } from '../src/supabase-auth-options.ts';

function fakeSecureStore() {
  const m = new Map<string, string>();
  return {
    m,
    async setItemAsync(k: string, v: string) {
      if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error('invalid key');
      if (new TextEncoder().encode(v).length > 2048) throw new Error('value too large');
      m.set(k, v);
    },
    async getItemAsync(k: string) { return m.get(k) ?? null; },
    async deleteItemAsync(k: string) { m.delete(k); },
  };
}

describe('STORY-085 AC6 token storage on Android', () => {
  it('STORY-085 AC6 stores and reads back a small value through the secure store', async () => {
    const ss = fakeSecureStore();
    const st = createSecureTokenStorage(ss);
    await st.setItem('sb-local-auth-token', 'abc');
    expect(await st.getItem('sb-local-auth-token')).toBe('abc');
    expect(ss.m.size).toBeGreaterThan(0);
  });

  it('STORY-085 AC6 a session JSON of about 6 KB (larger than the secure store allows per value) round-trips exactly', async () => {
    const ss = fakeSecureStore();
    const st = createSecureTokenStorage(ss);
    const big = JSON.stringify({ access_token: 'a'.repeat(3000), refresh_token: 'r'.repeat(40), user: { email: 'x@example.test', note: 'é'.repeat(1500) } });
    await st.setItem('sb-127.0.0.1-auth-token', big);
    expect(await st.getItem('sb-127.0.0.1-auth-token')).toBe(big);
  });

  it('STORY-085 AC6 overwriting with a shorter value leaves no stale part behind, and removeItem leaves nothing in the store', async () => {
    const ss = fakeSecureStore();
    const st = createSecureTokenStorage(ss);
    await st.setItem('k', 'x'.repeat(5000));
    await st.setItem('k', 'short');
    expect(await st.getItem('k')).toBe('short');
    await st.removeItem('k');
    expect(await st.getItem('k')).toBeNull();
    expect(ss.m.size).toBe(0);
  });

  it('STORY-085 AC6 a key the secure store would refuse is made safe by the adapter, not passed through', async () => {
    const ss = fakeSecureStore();
    const st = createSecureTokenStorage(ss);
    await st.setItem('sb:weird/key with spaces', 'v');
    expect(await st.getItem('sb:weird/key with spaces')).toBe('v');
  });

  it('STORY-085 M9 two different keys that would sanitise to the same safe key do not overwrite each other', async () => {
    const st = createSecureTokenStorage(fakeSecureStore());
    await st.setItem('a:b', 'first');
    await st.setItem('a/b', 'second');
    await st.setItem('a b', 'third');
    expect(await st.getItem('a:b')).toBe('first');
    expect(await st.getItem('a/b')).toBe('second');
    expect(await st.getItem('a b')).toBe('third');
    await st.removeItem('a/b');
    expect(await st.getItem('a:b')).toBe('first');
  });

  it('STORY-085 M9 the mobile Supabase auth options store the session in the secure store, persist it, and never read a session from a URL', async () => {
    const ss = fakeSecureStore();
    const o = createAuthOptions(ss);
    expect(o.persistSession).toBe(true);
    expect(o.detectSessionInUrl).toBe(false);
    expect(o.autoRefreshToken).toBe(true);
    await o.storage.setItem('sb-local-auth-token', JSON.stringify({ access_token: 'x' }));
    expect(ss.m.size).toBeGreaterThan(0);
    expect(await o.storage.getItem('sb-local-auth-token')).toBe(JSON.stringify({ access_token: 'x' }));
  });

  it('STORY-085 AC6 a missing key reads as null', async () => {
    expect(await createSecureTokenStorage(fakeSecureStore()).getItem('nope')).toBeNull();
  });

  it('STORY-085 AC6 the app source never imports AsyncStorage (tokens in plain storage)', () => {
    const roots = [resolve(import.meta.dirname, '../src'), resolve(import.meta.dirname, '../app'), resolve(import.meta.dirname, '../../../packages/core/src')];
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|jsx)$/.test(p)) files.push(p);
      }
    };
    roots.forEach(walk);
    const offenders = files.filter((f) => /async-storage|AsyncStorage|MMKV|mmkv|localStorage|sessionStorage|SharedPreferences/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('STORY-085 AC6 / SR-12 the Android backup is off, so tokens in the secure store are not copied to a Google backup', () => {
    const { exp } = getConfig(resolve(import.meta.dirname, '..'), { skipSDKVersionRequirement: true });
    expect(exp.android?.allowBackup).toBe(false);
  });
});

// M9 wiring: the real mobile client module must build the Supabase client with the secure-storage auth options, not just offer them.
describe('STORY-085 M9 the mobile Supabase client is wired to the secure store', () => {
  it('STORY-085 M9 apps/mobile/src/supabase.ts calls createClient with auth equal to createAuthOptions(SecureStore)', async () => {
    const createClient = vi.fn(() => ({ auth: {} }));
    const secure = fakeSecureStore();
    vi.resetModules();
    vi.doMock('@supabase/supabase-js', () => ({ createClient }));
    vi.doMock('expo-secure-store', () => ({ setItemAsync: secure.setItemAsync, getItemAsync: secure.getItemAsync, deleteItemAsync: secure.deleteItemAsync }));
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
    await import('../src/supabase.ts');
    expect(createClient).toHaveBeenCalledTimes(1);
    const [url, key, options] = createClient.mock.calls[0] as unknown as [string, string, { auth: ReturnType<typeof createAuthOptions> }];
    expect(url).toBe('http://127.0.0.1:54321');
    expect(key).toBe('sb_publishable_test');
    const expected = createAuthOptions(secure);
    expect({ ...options.auth, storage: undefined }).toEqual({ ...expected, storage: undefined });
    // and its storage is the secure one: a write lands in the (mocked) SecureStore module
    await options.auth.storage.setItem('sb-local-auth-token', 'v');
    expect(secure.m.size).toBeGreaterThan(0);
    expect(await options.auth.storage.getItem('sb-local-auth-token')).toBe('v');
  });
});
