// STORY-085 AC6 and SR-11/SR-12: auth tokens live in the Keystore-backed secure store, never in AsyncStorage, never in the
// device backup, never logged. The fake secure store enforces two limits that expo-secure-store is believed to have and
// that are UNVERIFIED here (docs.expo.dev not reachable): a value over 2048 bytes is refused, and keys may only contain
// letters, digits, ".", "-" and "_". The adapter must cope with both, which is the safe way to code against an unconfirmed limit.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getConfig } from '@expo/config';
import { describe, expect, it } from 'vitest';
import { createSecureTokenStorage } from '../src/token-storage.ts';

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
    const offenders = files.filter((f) => /async-storage|AsyncStorage/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('STORY-085 AC6 / SR-12 the Android backup is off, so tokens in the secure store are not copied to a Google backup', () => {
    const { exp } = getConfig(resolve(import.meta.dirname, '..'), { skipSDKVersionRequirement: true });
    expect(exp.android?.allowBackup).toBe(false);
  });
});
