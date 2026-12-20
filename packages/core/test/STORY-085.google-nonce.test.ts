// STORY-085 AC2 / THREAT_MODEL F6 (security addendum 5). Supabase Auth compares sha256hex(the raw nonce it is sent) with the `nonce` claim of
// the Google ID token (GoTrue v2.199.0 internal/api/token_oidc.go:302-304, cited by the spike). So per attempt the client makes a CSPRNG raw
// nonce, gives Google sha256hex(raw), and gives Supabase Auth and prepare-invite the raw one. The platform adapters (web, Android) are tested
// in apps/*/test/STORY-085.google-adapter.test.ts; this file tests the shared part.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { getGoogleIdToken, newNonce } from '../src/google-nonce.ts';

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

describe('STORY-085 Google nonce', () => {
  it('STORY-085 newNonce returns a raw nonce of at least 128 bits and its sha256 hex', async () => {
    const n = await newNonce();
    expect(n.raw).toMatch(/^[A-Za-z0-9_-]{22,}$/); // 16 bytes in base64url is 22 characters
    expect(n.hashed).toBe(sha(n.raw));
    expect(n.hashed).toMatch(/^[0-9a-f]{64}$/);
  });

  it('STORY-085 two attempts never share a nonce', async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) seen.add((await newNonce()).raw);
    expect(seen.size).toBe(50);
  });

  it('STORY-085 getGoogleIdToken gives Google the HASH and returns the RAW nonce with the token', async () => {
    const native = vi.fn(async (_hashed: string) => 'google-id-token');
    const r = await getGoogleIdToken({ requestIdToken: native });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.idToken).toBe('google-id-token');
    expect(native).toHaveBeenCalledTimes(1);
    expect(native.mock.calls[0]![0]).toBe(sha(r.nonce));
    expect(native.mock.calls[0]![0]).not.toBe(r.nonce);
  });

  it('STORY-085 a cancelled prompt is reported as cancelled, a network error as no_network, anything else as failed', async () => {
    expect(await getGoogleIdToken({ requestIdToken: async () => { throw new Error('cancelled'); } })).toEqual({ ok: false, reason: 'cancelled' });
    expect(await getGoogleIdToken({ requestIdToken: async () => { throw new TypeError('fetch failed'); } })).toEqual({ ok: false, reason: 'no_network' });
    expect(await getGoogleIdToken({ requestIdToken: async () => { throw new Error('boom'); } })).toEqual({ ok: false, reason: 'failed' });
  });

  it('STORY-085 the raw nonce and the ID token are never logged', async () => {
    const logs: string[] = [];
    const r = await getGoogleIdToken({ requestIdToken: async () => 'secret-google-token', log: (e: string) => logs.push(e) });
    const raw = r.ok ? r.nonce : '';
    expect(raw).not.toBe('');
    for (const l of logs) { expect(l).not.toContain(raw); expect(l).not.toContain('secret-google-token'); }
  });
});
