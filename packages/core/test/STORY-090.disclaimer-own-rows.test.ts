// STORY-090 AC2 (S5-B5, security M1): an owner can read every member's disclaimer records, so the check must count only the caller's own.
import { describe, expect, it } from 'vitest';
import { createDisclaimerAck } from '../src/disclaimer-ack.ts';
import { createFamilyApi } from '../src/family-api.ts';

const V = 'disclaimer-ca2e694a';
const OWNER = 'owner-1';
const MEMBER = 'member-1';
// a stand-in server that, like the owner policy, returns the member's row too unless the request names the caller
const server = (urls: string[]) => async (url: string | URL | Request) => {
  const u = String(url); urls.push(u);
  const all = [{ account_id: MEMBER, text_version: V, granted_at: '2026-12-20T10:00:00Z' }];
  const named = new URL(u).searchParams.get('account_id');
  const rows = named === `eq.${OWNER}` ? all.filter((r) => r.account_id === OWNER) : all;
  return new Response(JSON.stringify(rows), { status: 200 });
};

describe('STORY-090 only the caller\'s own acknowledgement counts', () => {
  it('STORY-090 the read names the caller, and a member\'s agreement is not the owner\'s', async () => {
    const urls: string[] = [];
    const api = createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: server(urls) as typeof fetch });
    expect(await api.myDisclaimerAcks('t', OWNER, V)).toEqual({ versions: [], agreedAt: null });
    expect(urls[0]).toContain(`account_id=eq.${OWNER}`);
  });
  it('STORY-090 even if the server sent another account\'s row, it is dropped', async () => {
    const api = createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: (async () => new Response(JSON.stringify([{ account_id: MEMBER, text_version: V, granted_at: '2026-12-20T10:00:00Z' }]))) as typeof fetch });
    expect((await api.myDisclaimerAcks('t', OWNER, V))!.versions).toEqual([]);
  });
  it('STORY-090 an owner whose member has agreed still meets the step and sees no "Agreed on" time', async () => {
    const api = createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: server([]) as typeof fetch });
    const ack = createDisclaimerAck({
      version: V, readQueue: async () => null, writeQueue: async () => {}, removeQueue: async () => {},
      token: async () => 't', read: (t, a, v) => api.myDisclaimerAcks(t, a, v), send: async () => 'offline', now: () => '2026-12-21T00:00:00Z',
    });
    expect(await ack.check(OWNER)).toEqual({ needed: true, agreedAt: null });
  });
});
