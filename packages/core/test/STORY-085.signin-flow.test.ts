// STORY-085 AC2 (client side), AC3 and STORY-086 AC1 (client messaging). Pure logic with injected Google and auth adapters.
// What the real adapters return is UNVERIFIED (SLICE2_ACCEPTANCE.md section 9); the contract here is our own interface.
// Invite-only is recognised by the marker string `invite_only` in the auth error text: the Before User Created hook
// must reject with that message (STORY-086), and the integration test STORY-086.invite-only.int.test.ts proves the
// marker really reaches the client through Supabase Auth.
import { describe, expect, it, vi } from 'vitest';
import { signInWithGoogle } from '../src/signin.ts';

const okGoogle = { getIdToken: vi.fn(async () => ({ ok: true as const, idToken: 'id-token-xyz', nonce: 'nonce-1' })) };

describe('STORY-085 sign in with Google (client logic)', () => {
  it('STORY-085 AC2 passes the Google ID token and nonce to Supabase Auth with provider google and reports signed_in', async () => {
    const signInWithIdToken = vi.fn(async () => ({ ok: true as const }));
    const r = await signInWithGoogle({ google: okGoogle, auth: { signInWithIdToken } });
    expect(r.status).toBe('signed_in');
    expect(signInWithIdToken).toHaveBeenCalledExactlyOnceWith({ provider: 'google', token: 'id-token-xyz', nonce: 'nonce-1' });
  });

  it('STORY-085 AC3 a cancelled Google prompt returns cancelled, calls Supabase never, and carries no error text', async () => {
    const signInWithIdToken = vi.fn();
    const r = await signInWithGoogle({ google: { getIdToken: async () => ({ ok: false, reason: 'cancelled' }) }, auth: { signInWithIdToken } });
    expect(r).toEqual({ status: 'cancelled' });
    expect(signInWithIdToken).not.toHaveBeenCalled();
  });

  it('STORY-085 edge: no network while asking Google, or while calling Supabase, reports offline (message "You need internet to sign in")', async () => {
    const a = await signInWithGoogle({ google: { getIdToken: async () => ({ ok: false, reason: 'no_network' }) }, auth: { signInWithIdToken: vi.fn() } });
    expect(a.status).toBe('offline');
    const b = await signInWithGoogle({ google: okGoogle, auth: { signInWithIdToken: async () => { throw new TypeError('fetch failed'); } } });
    expect(b.status).toBe('offline');
  });

  it('STORY-086 AC1 a Supabase rejection carrying the invite_only marker is reported as invite_only, not as a generic failure', async () => {
    const r = await signInWithGoogle({ google: okGoogle, auth: { signInWithIdToken: async () => ({ ok: false, error: { message: 'Database error: invite_only', status: 422 } }) } });
    expect(r.status).toBe('invite_only');
  });

  it('STORY-085 any other Supabase error is a generic failure', async () => {
    const r = await signInWithGoogle({ google: okGoogle, auth: { signInWithIdToken: async () => ({ ok: false, error: { message: 'something else', status: 500 } }) } });
    expect(r.status).toBe('failed');
  });

  it('STORY-085 AC6 the result never contains the ID token or nonce', async () => {
    for (const auth of [
      { signInWithIdToken: async () => ({ ok: true as const }) },
      { signInWithIdToken: async () => ({ ok: false as const, error: { message: 'x' } }) },
    ]) {
      const r = JSON.stringify(await signInWithGoogle({ google: okGoogle, auth }));
      expect(r).not.toContain('id-token-xyz');
      expect(r).not.toContain('nonce-1');
    }
  });
});
