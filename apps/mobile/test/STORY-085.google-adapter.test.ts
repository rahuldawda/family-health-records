// STORY-085 / THREAT_MODEL F6 (security addendum 5), mobile adapter. src/google-adapter.ts exports
// createGoogleAdapter({ requestIdToken(hashedNonce): Promise<string>, log? }) -> { getIdToken(): Promise<GoogleResult> }, where requestIdToken
// is the platform call (the native Google sign-in module, or the stand-in in the E2E build).
// Rules: a fresh CSPRNG raw nonce of at least 128 bits per attempt; Google gets sha256hex(raw); the caller gets raw back; raw is never logged.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createGoogleAdapter } from '../src/google-adapter.ts';

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

describe('STORY-085 mobile Google adapter', () => {
  it('STORY-085 gives Google the sha256 hex of a fresh raw nonce of at least 128 bits and returns the raw nonce with the token', async () => {
    const requestIdToken = vi.fn(async (_h: string) => 'google-token');
    const r = await createGoogleAdapter({ requestIdToken }).getIdToken();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.idToken).toBe('google-token');
    expect(r.nonce.length).toBeGreaterThanOrEqual(22);
    expect(requestIdToken.mock.calls[0]![0]).toBe(sha(r.nonce));
  });

  it('STORY-085 two attempts use two different nonces', async () => {
    const seen: string[] = [];
    const a = createGoogleAdapter({ requestIdToken: async (h) => { seen.push(h); return 't'; } });
    const [x, y] = [await a.getIdToken(), await a.getIdToken()];
    expect(seen[0]).not.toBe(seen[1]);
    expect(x.ok && y.ok && x.nonce !== y.nonce).toBe(true);
  });

  it('STORY-085 a cancelled prompt is reported as cancelled', async () => {
    const r = await createGoogleAdapter({ requestIdToken: async () => { throw new Error('cancelled'); } }).getIdToken();
    expect(r).toEqual({ ok: false, reason: 'cancelled' });
  });

  it('STORY-085 the raw nonce is never logged', async () => {
    const logs: string[] = [];
    const r = await createGoogleAdapter({ requestIdToken: async () => 'tok', log: (e: string) => logs.push(e) }).getIdToken();
    const raw = r.ok ? r.nonce : '';
    expect(raw).not.toBe('');
    for (const l of logs) expect(l).not.toContain(raw);
  });
});
