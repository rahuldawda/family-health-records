// STORY-067 (Android): the answer of redeem-invite is lost after the join. With the app's own join ports and network client: a member stays signed in; anyone else is
// signed out on this phone as before (AppRoot's SIGNED_OUT handler does the wiping).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createBackend, joinWithInvite } from '@fhr/core';
import { mobileJoinPorts } from '../src/join-ports.ts';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function phone(aboutYou: () => Response) {
  const calls: string[] = [];
  const backend = createBackend({
    url: 'https://p.test', publishableKey: 'k',
    fetchFn: (async (url: string) => {
      const name = url.split('/functions/v1/')[1]!;
      calls.push(name);
      if (name === 'prepare-invite') return json(200, { ok: true });
      if (name === 'redeem-invite') throw new TypeError('Network request failed');
      return aboutYou();
    }) as typeof fetch,
  });
  const signOutHere = vi.fn(async () => ({ error: null }));
  const run = () => joinWithInvite({
    token: 'TOKEN', consent: { privacy_notice: { text_version: 'p' }, family_visibility: { text_version: 'f' } },
    google: { getIdToken: async () => ({ ok: true, idToken: 'gid', nonce: 'n' }) },
    auth: { signInWithIdToken: async () => ({ ok: true }) },
    ...mobileJoinPorts({ backend, accessToken: async () => 'at', signOutHere }),
  });
  return { run, calls, signOutHere };
}

describe('STORY-067 Android: the answer of redeem-invite is lost', () => {
  it('STORY-067 a member keeps the session and goes on as after a join', async () => {
    const h = phone(() => json(200, { full_name: '', date_of_birth: null, confirmed: false }));
    expect(await h.run()).toEqual({ status: 'joined' });
    expect(h.signOutHere).not.toHaveBeenCalled();
    expect(h.calls).toEqual(['prepare-invite', 'redeem-invite', 'get-about-you']);
  });
  it('STORY-067 not a member: today\'s message and a sign-out on this phone', async () => {
    const h = phone(() => json(404, { error: 'not_found' }));
    expect(await h.run()).toEqual({ status: 'offline' });
    expect(h.signOutHere).toHaveBeenCalledTimes(1);
  });
  it('STORY-067 AppRoot joins through these ports and signs out on this phone only', () => {
    const src = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    expect(src).toContain("...mobileJoinPorts({ backend, accessToken, signOutHere: () => supabase.auth.signOut({ scope: 'local' }) }),");
  });
});
