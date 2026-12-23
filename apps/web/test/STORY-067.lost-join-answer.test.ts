// STORY-067 (web): the answer of redeem-invite is lost after the join. With the app's own join ports, session manager and network client: a member stays signed in;
// anyone else is signed out and everything a sign-out removes is removed, as before.
import { describe, expect, it, vi } from 'vitest';
import { createBackend, createSessionManager, joinWithInvite, type Session } from '@fhr/core';
import { webJoinPorts } from '../src/join-ports.ts';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function web(aboutYou: () => Response) {
  const calls: string[] = [];
  const backend = createBackend({
    url: 'https://p.test', publishableKey: 'k',
    fetchFn: (async (url: string) => {
      const name = url.split('/functions/v1/')[1]!;
      calls.push(name);
      if (name === 'prepare-invite') return json(200, { ok: true });
      if (name === 'redeem-invite') return new Response('', { status: 503 });
      return aboutYou();
    }) as typeof fetch,
  });
  let stored: Session | null = null;
  const revoke = vi.fn(async () => {});
  const wipeCache = vi.fn(async () => {});
  const manager = createSessionManager({
    store: { load: async () => stored, save: async (s) => { stored = s; }, clear: async () => { stored = null; } },
    refresh: async () => ({ ok: false, reason: 'network' }), revoke, now: () => 0, wipeCache,
  });
  const forgetNames = vi.fn();
  const run = () => joinWithInvite({
    token: 'TOKEN', consent: { privacy_notice: { text_version: 'p' }, family_visibility: { text_version: 'f' } },
    google: { getIdToken: async () => ({ ok: true, idToken: 'gid', nonce: 'n' }) },
    auth: { signInWithIdToken: async () => { await manager.adopt({ accessToken: 'at', refreshToken: 'rt', expiresAt: 3600 }); return { ok: true }; } },
    ...webJoinPorts({ backend, manager, forgetNames }),
  });
  return { run, calls, revoke, wipeCache, forgetNames, session: () => stored };
}

describe('STORY-067 web: the answer of redeem-invite is lost', () => {
  it('STORY-067 a member keeps the session and goes on as after a join', async () => {
    const h = web(() => json(200, { full_name: '', date_of_birth: null, confirmed: false }));
    expect(await h.run()).toEqual({ status: 'joined' });
    expect(h.session()).not.toBeNull();
    expect(h.forgetNames).not.toHaveBeenCalled();
    expect(h.calls).toEqual(['prepare-invite', 'redeem-invite', 'get-about-you']);
  });
  it('STORY-067 not a member: signed out, and names, cache, stored session and server session all go', async () => {
    const h = web(() => json(404, { error: 'not_found' }));
    expect(await h.run()).toEqual({ status: 'failed' });
    expect(h.session()).toBeNull();
    expect(h.forgetNames).toHaveBeenCalledTimes(1);
    expect(h.revoke).toHaveBeenCalledTimes(1);
    expect(h.wipeCache).toHaveBeenCalledTimes(1);
  });
});
