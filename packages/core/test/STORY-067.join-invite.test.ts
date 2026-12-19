// STORY-067 AC1, AC9, AC11 (client orchestration). Pure logic with injected ports. Written by react-developer to pin the order
// Google -> prepare-invite -> sign-in -> redeem-invite and the mapping of server codes to screens; the server side is covered by the
// protected integration tests.
import { describe, expect, it, vi } from 'vitest';
import { joinWithInvite, type BackendResult } from '../src/join-invite.ts';

const consent = { privacy_notice: { text_version: 'privacy-1' }, family_visibility: { text_version: 'family-1' } };
const ok: BackendResult = { ok: true };
const err = (status: number, code: string): BackendResult => ({ ok: false, status, code });

function make(o: { google?: unknown; prepare?: BackendResult | Error; signIn?: { ok: boolean } | Error; redeem?: BackendResult | Error } = {}) {
  const calls: string[] = [];
  const settle = <T,>(v: T | Error) => (v instanceof Error ? Promise.reject(v) : Promise.resolve(v));
  const ports = {
    google: { getIdToken: vi.fn(async () => { calls.push('google'); return (o.google ?? { ok: true, idToken: 'gid', nonce: 'raw-nonce' }) as never; }) },
    auth: { signInWithIdToken: vi.fn(async () => { calls.push('signin'); return (await settle(o.signIn ?? { ok: true })) as never; }) },
    prepareInvite: vi.fn(async () => { calls.push('prepare'); return settle(o.prepare ?? ok); }),
    redeemInvite: vi.fn(async () => { calls.push('redeem'); return settle(o.redeem ?? ok); }),
    discardSession: vi.fn(async () => { calls.push('discard'); }),
  };
  return { ports, calls, run: () => joinWithInvite({ token: 'TOKEN', consent, ...ports }) };
}

describe('STORY-067 join with an invite (client logic)', () => {
  it('STORY-067 AC1 the order is Google, prepare-invite, sign-in, redeem-invite, and the same raw nonce goes to prepare and sign-in', async () => {
    const h = make();
    expect(await h.run()).toEqual({ status: 'joined' });
    expect(h.calls).toEqual(['google', 'prepare', 'signin', 'redeem']);
    expect(h.ports.prepareInvite).toHaveBeenCalledExactlyOnceWith({ token: 'TOKEN', googleIdToken: 'gid', nonce: 'raw-nonce' });
    expect(h.ports.auth.signInWithIdToken).toHaveBeenCalledExactlyOnceWith({ provider: 'google', token: 'gid', nonce: 'raw-nonce' });
    expect(h.ports.redeemInvite).toHaveBeenCalledExactlyOnceWith({ token: 'TOKEN', consent, method: 'button' });
  });

  it('STORY-067 AC1 a cancelled Google prompt stops before any server call', async () => {
    const h = make({ google: { ok: false, reason: 'cancelled' } });
    expect(await h.run()).toEqual({ status: 'cancelled' });
    expect(h.calls).toEqual(['google']);
  });

  it.each([
    ['invite_unusable', 400, 'unknown'], ['invite_used', 409, 'used'], ['invite_expired', 410, 'expired'], ['id_token_invalid', 401, 'failed'], ['rate_limited', 429, 'failed'],
  ] as const)('STORY-067 AC7 prepare-invite %s shows %s and signs nobody in', async (code, status, shown) => {
    const h = make({ prepare: err(status, code) });
    expect(await h.run()).toEqual({ status: shown });
    expect(h.calls).toEqual(['google', 'prepare']);
  });

  it('STORY-067 a network failure at prepare-invite is offline and nothing is signed in', async () => {
    const h = make({ prepare: new TypeError('fetch failed') });
    expect(await h.run()).toEqual({ status: 'offline' });
    expect(h.calls).toEqual(['google', 'prepare']);
  });

  it('STORY-067 AC9 an existing member is told so and keeps their session', async () => {
    const h = make({ redeem: err(409, 'already_member') });
    expect(await h.run()).toEqual({ status: 'member' });
    expect(h.ports.discardSession).not.toHaveBeenCalled();
  });

  it.each([['claim_expired', 410, 'expired'], ['invite_used', 409, 'used'], ['claim_mismatch', 403, 'failed'], ['consent_missing', 400, 'failed']] as const)(
    'STORY-067 AC3 redeem-invite %s shows %s and discards the half-joined session', async (code, status, shown) => {
      const h = make({ redeem: err(status, code) });
      expect(await h.run()).toEqual({ status: shown });
      expect(h.ports.discardSession).toHaveBeenCalledTimes(1);
    });

  it('STORY-067 a sign-in rejection after the claim is a failure, not a join, and redeem is never called', async () => {
    const h = make({ signIn: { ok: false } });
    expect(await h.run()).toEqual({ status: 'failed' });
    expect(h.ports.redeemInvite).not.toHaveBeenCalled();
  });

  it('STORY-067 AC13 the result never holds the invite token or an ID token', async () => {
    for (const o of [{}, { prepare: err(400, 'invite_unusable') }, { redeem: err(409, 'invite_used') }]) {
      const r = JSON.stringify(await make(o).run());
      expect(r).not.toContain('TOKEN');
      expect(r).not.toContain('gid');
    }
  });
});
