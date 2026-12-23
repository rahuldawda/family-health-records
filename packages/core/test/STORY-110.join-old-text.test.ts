import { describe, expect, it, vi } from 'vitest';
import { joinWithInvite, type BackendResult } from '../src/join-invite.ts';

const run = async (redeem: BackendResult) => {
  const discardSession = vi.fn(async () => {});
  const r = await joinWithInvite({
    token: 't', consent: { privacyTextVersion: 'p', familyTextVersion: 'f' } as never,
    google: { getIdToken: async () => ({ ok: true, idToken: 'i', nonce: 'n' }) },
    auth: { signInWithIdToken: async () => ({ ok: true }) } as never,
    prepareInvite: async () => ({ ok: true }), redeemInvite: async () => redeem, discardSession,
  });
  return { status: r.status, discarded: discardSession.mock.calls.length };
};

describe('STORY-110 joining with a replaced consent text', () => {
  it('STORY-110 consent_outdated ends as "outdated" and drops the session', async () => {
    expect(await run({ ok: false, status: 400, code: 'consent_outdated' })).toEqual({ status: 'outdated', discarded: 1 });
  });
  it('STORY-110 consent_missing is not an update: it stays a plain failure', async () => {
    expect((await run({ ok: false, status: 400, code: 'consent_missing' })).status).toBe('failed');
  });
});
