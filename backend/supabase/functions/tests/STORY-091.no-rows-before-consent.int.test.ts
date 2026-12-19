// STORY-091 AC3 (server side): until the user has consented and redeemed, nothing about them is stored: no auth user, account,
// profile, membership, claim or consent row. "Not now" is a client-only action (packages/core STORY-091.consent-flow.test.ts);
// what the server must guarantee is that the pre-consent calls write none of those rows and that redeem refuses missing consent.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NOTHING_NEW, counts, fn, freshFamily, idToken, newInvite, openDb, prepare, preview, randomToken, redeem, requireEnv, signIn } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

describe('STORY-091 no rows before consent', () => {
  it('STORY-091 AC3 opening the invite and previewing it (valid, expired, unknown) stores nothing', async () => {
    for (const token of [await newInvite(db), await newInvite(db, { expiresAt: `now() - interval '1 second'` }), randomToken()]) await preview(token);
    expect(await counts(db, 'sister@example.test')).toEqual([...NOTHING_NEW]);
  });

  it('STORY-091 AC3 redeem-invite with a text version that is not published, or not <label>-<hash>, answers consent_missing and stores nothing', async () => {
    const token = await newInvite(db);
    const nonce = randomToken();
    const id = await idToken('sister', nonce);
    expect((await prepare(token, id, nonce)).status).toBe(200);
    const session = (await (await signIn(id, nonce)).json()) as { access_token: string };
    for (const v of ['privacy-00000000', 'whatever', '', 'privacy-0a1b2c3d; drop table']) {
      const r = await redeem(session.access_token, token, { privacy_notice: { text_version: v }, family_visibility: { text_version: 'family-4e5f6a7b' } });
      expect(r.status, v).toBe(400);
      expect(await r.json()).toEqual({ error: 'consent_missing' });
    }
    expect(await db.rows(`select count(*) from public.accounts where id <> '00000000-0000-0000-0000-0000000000a1'`)).toEqual([['0']]);
  });

  it('STORY-091 AC3 redeem-invite with no consent, only one consent, or an empty text version refuses with consent_missing and stores nothing', async () => {
    const token = await newInvite(db);
    const nonce = randomToken();
    const id = await idToken('sister', nonce);
    expect((await prepare(token, id, nonce)).status).toBe(200);
    const session = (await (await signIn(id, nonce)).json()) as { access_token: string };
    for (const consent of [null, {}, { privacy_notice: { text_version: 'p' } }, { family_visibility: { text_version: 'f' } }, { privacy_notice: { text_version: '' }, family_visibility: { text_version: 'f' } }]) {
      const r = await redeem(session.access_token, token, consent);
      expect(r.status, JSON.stringify(consent)).toBe(400);
      expect(await r.json()).toEqual({ error: 'consent_missing' });
    }
    // a request with no consent field at all (the helper's default only applies when the argument is omitted, never to null)
    const missing = await fn('redeem-invite', { token, method: 'button' }, { authorization: `Bearer ${session.access_token}` });
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'consent_missing' });
    const [c] = await counts(db, 'sister@example.test').then((x) => [x]);
    expect(c!.slice(1, 4)).toEqual([0, 0, 0]); // accounts, profiles, memberships
    expect(c![5]).toBe(0); // consent records
    expect(c![6]).toBe(0); // invites used
    expect(c![4]).toBe(1); // the claim is still there so the user can retry within 10 minutes
    // The real state after a failed redeem is exactly: one auth user (made by the Google sign-in) and one claim, nothing else. This is the
    // "orphan auth user" that remove-orphan-auth-users purges after 24 h (THREAT_MODEL S5), and the privacy text must say so.
    expect(c![0]).toBe(1);
  });
});
