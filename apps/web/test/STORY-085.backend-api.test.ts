// STORY-085 / STORY-067 web HTTP client (react-developer's own test): request shapes, refusal versus network failure, no token in URLs.
import { describe, expect, it } from 'vitest';
import { createBackend } from '../src/backend-api.ts';

function fake(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  return { calls, b: createBackend({ url: 'https://p.example.test/', publishableKey: 'pk', fetchFn, nowSeconds: () => 1000 }) };
}

describe('STORY-085 web backend client', () => {
  it('STORY-085 sign-in posts provider, id_token and the raw nonce to the id_token grant and returns a session', async () => {
    const { b, calls } = fake(200, { access_token: 'a', refresh_token: 'r', expires_in: 60 });
    const r = await b.signInWithIdToken({ token: 'g', nonce: 'n' });
    expect(r).toEqual({ ok: true, session: { accessToken: 'a', refreshToken: 'r', expiresAt: 1060 } });
    expect(calls[0]!.url).toBe('https://p.example.test/auth/v1/token?grant_type=id_token');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ provider: 'google', id_token: 'g', nonce: 'n' });
  });

  it('STORY-086 AC1 the hook rejection message reaches the caller so core can show the invite-only screen', async () => {
    const { b } = fake(403, { code: 403, error_code: 'unknown', msg: 'invite_only' });
    expect(await b.signInWithIdToken({ token: 'g', nonce: 'n' })).toEqual({ ok: false, error: { message: 'invite_only', status: 403 } });
  });

  it('STORY-085 AC4 a refused refresh is invalid, a server error is a network problem', async () => {
    expect(await fake(400, { error: 'invalid_grant' }).b.refresh('r')).toEqual({ ok: false, reason: 'invalid' });
    expect(await fake(503, {}).b.refresh('r')).toEqual({ ok: false, reason: 'network' });
  });

  it('STORY-067 AC13 the invite token is only ever in a POST body to /functions/v1/*, never in a URL', async () => {
    const { b, calls } = fake(200, { family_name: 'F', inviter_first_name: 'I', member_count: 2 });
    await b.invitePreview('SECRETTOKEN');
    await b.prepareInvite({ token: 'SECRETTOKEN', googleIdToken: 'g', nonce: 'n' });
    for (const c of calls) { expect(c.url).not.toContain('SECRETTOKEN'); expect(c.init.method).toBe('POST'); expect(c.url).toContain('/functions/v1/'); }
  });

  it('STORY-067 AC7 any preview failure is the same invite_unusable', async () => {
    expect(await fake(400, { error: 'invite_unusable' }).b.invitePreview('t')).toEqual({ ok: false, code: 'invite_unusable' });
    expect(await fake(404, {}).b.invitePreview('t')).toEqual({ ok: false, code: 'invite_unusable' });
  });
});
