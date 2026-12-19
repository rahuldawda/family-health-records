// Harness self-test (OD-019). The sign-in tests rely on the stand-in minting tokens a real verifier accepts
// or rejects for the right reasons, so this proves the stand-in itself: signature, claims, expiry, tampering.
// It uses only node:crypto and loopback; it does not test Supabase.
import { createPublicKey, createVerify } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IDENTITIES, STANDIN_CLIENT_ID, startStandIn, type StandIn } from '../../e2e/support/standin-oidc.ts';

let s: StandIn;
beforeAll(async () => { s = await startStandIn(); });
afterAll(async () => { await s.stop(); });

const decode = (t: string) => JSON.parse(Buffer.from(t.split('.')[1]!, 'base64url').toString('utf8')) as Record<string, unknown>;
async function verifies(token: string): Promise<boolean> {
  const jwks = (await (await fetch(s.jwksUrl)).json()) as { keys: Array<Record<string, string>> };
  const [h, p, sig] = token.split('.') as [string, string, string];
  const key = createPublicKey({ key: jwks.keys[0] as never, format: 'jwk' });
  return createVerify('RSA-SHA256').update(`${h}.${p}`).verify(key, Buffer.from(sig, 'base64url'));
}

describe('STORY-085 stand-in OIDC provider (harness self-test, OD-019)', () => {
  it('STORY-085 L7 the default bind address is loopback, not all interfaces', async () => {
    expect(s.url).toContain('127.0.0.1');
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(new URL('../../e2e/support/standin-oidc.ts', import.meta.url), 'utf8')).toMatch(/process\.env\.STANDIN_HOST \?\? '127\.0\.0\.1'/);
  });

  it('STORY-085 publishes a discovery document whose issuer and jwks_uri match the server', async () => {
    const d = (await (await fetch(`${s.url}/.well-known/openid-configuration`)).json()) as Record<string, unknown>;
    expect(d.issuer).toBe(s.issuer);
    expect(d.jwks_uri).toBe(s.jwksUrl);
  });

  it('STORY-085 mints an RS256 token that verifies against the published JWKS and carries the expected claims', async () => {
    const t = await s.mint({ email: 'a@example.test', name: 'A Person', nonce: 'n-1' });
    expect(await verifies(t)).toBe(true);
    const c = decode(t);
    expect(c).toMatchObject({ iss: s.issuer, aud: STANDIN_CLIENT_ID, email: 'a@example.test', email_verified: true, name: 'A Person', nonce: 'n-1' });
    expect(Number(c.exp)).toBeGreaterThan(Date.now() / 1000 + 3000);
  });

  it('STORY-085 can mint the bad cases the negative tests need: wrong audience, expired, unverified email, wrong issuer, tampered signature', async () => {
    expect(decode(await s.mint({ email: 'a@example.test', aud: 'someone-else' })).aud).toBe('someone-else');
    expect(Number(decode(await s.mint({ email: 'a@example.test', ttlSeconds: -5 })).exp)).toBeLessThan(Date.now() / 1000);
    expect(decode(await s.mint({ email: 'a@example.test', emailVerified: false })).email_verified).toBe(false);
    expect(decode(await s.mint({ email: 'a@example.test', iss: 'https://evil.example.test' })).iss).toBe('https://evil.example.test');
    expect(await verifies(await s.mint({ email: 'a@example.test', badSignature: true }))).toBe(false);
  });

  it('STORY-085 can mint a token with no email claim or no nonce claim', async () => {
    const a = decode(await s.mint({ email: 'a@example.test', omitEmail: true, nonce: 'n' }));
    expect(a.email).toBeUndefined();
    expect(a.nonce).toBe('n');
    expect(decode(await s.mint({ email: 'a@example.test', nonce: 'n', omitNonce: true })).nonce).toBeUndefined();
  });

  it('STORY-085 /token serves a preset identity with the requested nonce, and "cancel" answers the way a cancelled prompt does', async () => {
    const ok = await fetch(`${s.url}/token?identity=sister&nonce=abc`);
    expect(ok.status).toBe(200);
    const c = decode(((await ok.json()) as { id_token: string }).id_token);
    expect(c).toMatchObject({ email: IDENTITIES.sister!.email, nonce: 'abc' });
    expect((await fetch(`${s.url}/token?identity=cancel`)).status).toBe(400);
    expect((await fetch(`${s.url}/token?identity=nobody`)).status).toBe(400);
  });

  it('STORY-085 /__identity changes who the next /token call is, and rejects unknown names', async () => {
    expect((await fetch(`${s.url}/__identity`, { method: 'POST', body: JSON.stringify({ name: 'brother' }) })).status).toBe(200);
    const c = decode(((await (await fetch(`${s.url}/token`)).json()) as { id_token: string }).id_token);
    expect(c.email).toBe(IDENTITIES.brother!.email);
    expect((await fetch(`${s.url}/__identity`, { method: 'POST', body: JSON.stringify({ name: 'nobody' }) })).status).toBe(400);
  });
});
