// STORY-051 (PR 136 security review M1): headers arrive, the body does not. That is "could not be read", never an answer: "About you not confirmed" removes the saved emergency cards and signs out,
// and an empty card list replaces the saved set.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const api = (fetchFn: typeof fetch) => createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn, startupTimeoutMs: 10_000 });
/** Status and headers at once; the body stalls until the request is aborted, as with expo/fetch. */
const stalled = ((_u: unknown, init?: RequestInit) => Promise.resolve({
  ok: true, status: 200,
  json: () => new Promise((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); }),
} as unknown as Response)) as typeof fetch;
/** The connection is cut in the middle of the body. */
const cut = (status = 200) => (async () => ({ ok: status < 300, status, json: async () => { throw new SyntaxError('Unexpected end of JSON input'); } }) as unknown as Response) as unknown as typeof fetch;
const body = (text: string) => (async () => new Response(text, { status: 200 })) as typeof fetch;
afterEach(() => { vi.useRealTimers(); });

describe('STORY-051 a body that stalls past the limit', () => {
  it('STORY-051 get-about-you, the deletion status and the consent read are all "could not be read"', async () => {
    vi.useFakeTimers();
    const a = api(stalled);
    const about = a.getAboutYou('t'); const del = a.deletionStatus('t'); const acks = a.myDisclaimerAcks('t', 'me', 'v');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await about).toEqual({ ok: false, status: 0, code: 'offline' });
    expect(await del).toBeNull();
    expect(await acks).toBeNull();
  });
});

describe('STORY-051 a body that is cut or is not the answer', () => {
  it('STORY-051 get-about-you fails when the body is cut', async () => {
    expect(await api(cut()).getAboutYou('t')).toMatchObject({ ok: false });
  });
  it('STORY-051 get-about-you fails when `confirmed` is not a boolean, and passes both booleans through', async () => {
    for (const text of ['', '{}', '{"confirmed":"true"}', '{"full_name":"A"}', '[]', 'null']) expect(await api(body(text)).getAboutYou('t'), text).toMatchObject({ ok: false });
    for (const confirmed of [true, false]) expect(await api(body(JSON.stringify({ full_name: '', date_of_birth: null, confirmed }))).getAboutYou('t')).toMatchObject({ ok: true, about: { confirmed } });
  });
  it('STORY-051 the offline cards are never "none" because the list could not be read: the saved set would be replaced by it', async () => {
    for (const fetchFn of [cut(), body(''), body('{}'), body('<html></html>')]) expect(await api(fetchFn).offlineEmergencyCards('t')).toEqual({ ok: false, code: 'failed' });
    expect(await api(body('[]')).offlineEmergencyCards('t')).toEqual({ ok: true, cards: [] });
  });
});
