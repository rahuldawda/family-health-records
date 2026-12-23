// STORY-051 AC2, docs/security/STORY-051-offline-start.md: the two gate reads say whether the server answered, did not, or refused. Only "did not" may open the saved copy.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const api = (fetchFn: typeof fetch) => createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn, startupTimeoutMs: 10_000 });
const answering = (status: number, body: string) => api((async () => new Response(body, { status })) as typeof fetch);
afterEach(() => { vi.useRealTimers(); });

async function both(a: ReturnType<typeof api>) { return [(await a.gateDeletionStatus('t')).answer, (await a.gateAboutYou('t')).answer]; }

describe('STORY-051 what a gate read tells', () => {
  it('STORY-051 no answer: a failed request, a server error, a request timeout, a captive portal page', async () => {
    expect(await both(api((async () => { throw new TypeError('x'); }) as typeof fetch))).toEqual(['no_answer', 'no_answer']);
    for (const s of [408, 500, 502, 503, 504, 522]) expect(await both(answering(s, '{}')), String(s)).toEqual(['no_answer', 'no_answer']);
    expect(await both(answering(200, '<html>Sign in to Wi-Fi</html>'))).toEqual(['no_answer', 'no_answer']);
  });
  it('STORY-051 no answer: a get-about-you that does not say whether it is confirmed', async () => {
    for (const body of ['{}', '{"confirmed":"true"}']) expect(await answering(200, body).gateAboutYou('t'), body).toEqual({ answer: 'no_answer', about: null });
  });
  it('STORY-051 no answer: nothing within the limit', async () => {
    vi.useFakeTimers();
    const r = api(((_u: unknown, init?: RequestInit) => new Promise((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); })) as typeof fetch).gateDeletionStatus('t');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await r).toEqual({ answer: 'no_answer', status: null });
  });
  const ours = { functions: '{"error":"unauthorized"}', database: '{"code":"PGRST301","message":"JWT expired"}' };
  const shaped = (status: number) => api((async (u: unknown) => new Response(String(u).includes('/rest/v1/') ? ours.database : ours.functions, { status })) as typeof fetch);
  it('STORY-051 in our own shape: 401 is a question (unauthorized), 403 is refused', async () => {
    expect(await both(shaped(401))).toEqual(['unauthorized', 'unauthorized']);
    expect(await both(shaped(403))).toEqual(['refused', 'refused']);
  });
  it('STORY-051 T3 no answer: a 401 or 403 that is not our API\'s own shape', async () => {
    for (const s of [401, 403]) for (const body of ['{}', '{"message":"Invalid API key"}', '{"code":401,"message":"Invalid JWT"}', '<html></html>']) expect(await both(answering(s, body)), `${s} ${body}`).toEqual(['no_answer', 'no_answer']);
  });
  it('STORY-051 the membership read carries a 401 or 403 only when the database itself says it', async () => {
    for (const s of [401, 403]) {
      expect(await answering(s, ours.database).loadGroupState('t')).toMatchObject({ ok: false, status: s });
      for (const body of ['<html></html>', '{"message":"x"}', ours.functions]) expect(await answering(s, body).loadGroupState('t'), body).toMatchObject({ ok: false, status: 0 });
    }
  });
  it('STORY-051 answered: the value on success, nothing on another error', async () => {
    expect(await answering(200, '{"state":"locked"}').gateDeletionStatus('t')).toEqual({ answer: 'answered', status: { state: 'locked' } });
    expect(await answering(200, '{"full_name":"A","date_of_birth":null,"confirmed":true}').gateAboutYou('t')).toEqual({ answer: 'answered', about: { fullName: 'A', dateOfBirth: null, confirmed: true } });
    for (const s of [400, 404, 429]) expect(await both(answering(s, '{}')), String(s)).toEqual(['answered', 'answered']);
  });
});
