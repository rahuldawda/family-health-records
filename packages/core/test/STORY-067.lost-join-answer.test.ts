// STORY-067: redeem-invite may commit and its answer may then be lost. The person is a member, so they are never told the sign-in failed (and later that the
// invite is used): the client asks once, with the about-you read, and never sends redeem-invite again. The real network client runs against a fake server.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from '../src/backend-api.ts';
import { joinWithInvite } from '../src/join-invite.ts';

const consent = { privacy_notice: { text_version: 'privacy-1' }, family_visibility: { text_version: 'family-1' } };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const hang = (init?: RequestInit) => new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))); });
type Answer = (init?: RequestInit) => Response | Promise<Response>;

const member: Answer = () => json(200, { full_name: '', date_of_birth: null, confirmed: false });
const notMember: Answer = () => json(404, { error: 'not_found' });
const lost: Record<string, Answer> = {
  'a network error': () => { throw new TypeError('Failed to fetch'); },
  'no answer in time': hang,
  'a 503 with an empty body': () => new Response('', { status: 503 }),
  'a 500 server_error': () => json(500, { error: 'server_error' }),
  'a 504 from a gateway': () => new Response('<html>Gateway Timeout</html>', { status: 504 }),
  'a 200 that is not ours': () => new Response('<html>Sign in to the Wi-Fi</html>', { status: 200 }),
  'a 401 that is not ours': () => json(401, { message: 'no' }),
};
/** What the screen showed before, and still shows, for a person who turns out not to be a member (or when nobody can say). */
const today = (name: string) => (name === 'a network error' || name === 'no answer in time' ? 'offline' : 'failed');

function join(redeem: Answer, aboutYou: Answer) {
  const calls: string[] = [];
  const backend = createBackend({
    url: 'https://p.test', publishableKey: 'k',
    fetchFn: (async (url: string, init?: RequestInit) => {
      const name = url.split('/functions/v1/')[1]!;
      calls.push(name);
      return (name === 'redeem-invite' ? redeem : aboutYou)(init);
    }) as typeof fetch,
  });
  const discard = vi.fn(async () => {});
  const run = joinWithInvite({
    token: 'TOKEN', consent,
    google: { getIdToken: async () => ({ ok: true, idToken: 'gid', nonce: 'n' }) },
    auth: { signInWithIdToken: async () => ({ ok: true }) },
    prepareInvite: async () => ({ ok: true }),
    redeemInvite: (i) => backend.redeemInvite('at', i),
    isMember: () => backend.isMember('at'),
    discardSession: discard,
  });
  return { run, calls, discard };
}

async function settle<T>(p: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(60_000);
  return p;
}

afterEach(() => { vi.useRealTimers(); });

describe('STORY-067 the answer of redeem-invite is lost', () => {
  it.each(Object.keys(lost))('STORY-067 %s: a member goes on as after a join, keeps the session, and redeem-invite is sent once', async (name) => {
    vi.useFakeTimers();
    const h = join(lost[name]!, member);
    expect(await settle(h.run)).toEqual({ status: 'joined' });
    expect(h.discard).not.toHaveBeenCalled();
    expect(h.calls).toEqual(['redeem-invite', 'get-about-you']);
  });
  it.each(Object.keys(lost))('STORY-067 %s: not a member gets today\'s message and the session is removed', async (name) => {
    vi.useFakeTimers();
    const h = join(lost[name]!, notMember);
    expect(await settle(h.run)).toEqual({ status: today(name) });
    expect(h.discard).toHaveBeenCalledTimes(1);
    expect(h.calls).toEqual(['redeem-invite', 'get-about-you']);
  });
  it.each(Object.keys(lost))('STORY-067 %s to the membership question too: today\'s message, nothing is taken as a yes', async (name) => {
    vi.useFakeTimers();
    const h = join(lost['a 503 with an empty body']!, lost[name]!);
    expect(await settle(h.run)).toEqual({ status: 'failed' });
    expect(h.discard).toHaveBeenCalledTimes(1);
    expect(h.calls).toEqual(['redeem-invite', 'get-about-you']);
  });
});

describe('STORY-067 a clear answer is taken as it is', () => {
  it('STORY-067 a join that answers is not asked about', async () => {
    const h = join(() => json(200, { ok: true }), member);
    expect(await h.run).toEqual({ status: 'joined' });
    expect(h.calls).toEqual(['redeem-invite']);
  });
  it.each([[409, 'invite_used', 'used'], [410, 'invite_expired', 'expired'], [410, 'claim_expired', 'expired'], [400, 'invite_unusable', 'unknown'], [403, 'claim_mismatch', 'failed'], [401, 'unauthorized', 'failed']] as const)(
    'STORY-067 AC5 %i %s from our function stays: nobody asks, even of a member, and the session is removed', async (status, code, shown) => {
      const h = join(() => json(status, { error: code }), member);
      expect(await h.run).toEqual({ status: shown });
      expect(h.calls).toEqual(['redeem-invite']);
      expect(h.discard).toHaveBeenCalledTimes(1);
    });
  it('STORY-067 AC9 already_member keeps the session and asks nothing', async () => {
    const h = join(() => json(409, { error: 'already_member' }), member);
    expect(await h.run).toEqual({ status: 'member' });
    expect(h.calls).toEqual(['redeem-invite']);
    expect(h.discard).not.toHaveBeenCalled();
  });
});
