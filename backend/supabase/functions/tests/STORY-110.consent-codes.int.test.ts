// STORY-110: through the real Edge Functions, a replaced text is 409 consent_outdated and one never published is 400 consent_missing (redeem-invite and create-profile;
// undo-consent-withdrawal is in STORY-101.undo-text-version.int.test.ts). Nothing is written either way. Synthetic data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, randomToken, redeem, requireEnv } from './helpers/flow.ts';
import { TEXT_VERSIONS, resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, type World } from './helpers/slice3.ts';

// published a day before everything else, so it is always a replaced one
const OLD = { privacy_notice: 'privacy-11000a0a', managed_adult: 'managed-11000a0a' };

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
const unpublish = () => db.exec(`delete from public.consent_text_versions where text_version in ('${OLD.privacy_notice}', '${OLD.managed_adult}')`);
beforeAll(async () => {
  requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db);
  await unpublish();
  await db.exec(`insert into public.consent_text_versions (kind, text_version, published_at) values ('privacy_notice', '${OLD.privacy_notice}', now() - interval '30 days'), ('managed_adult', '${OLD.managed_adult}', now() - interval '30 days')`);
}, 180_000);
afterAll(async () => { if (db) await unpublish(); await db?.close(); });

describe('STORY-110 the two refusal codes', () => {
  it('STORY-110 AC10 redeem-invite: consent_outdated for a replaced text, consent_missing for one never published', async () => {
    const token = randomToken();
    const consent = (privacy: string) => ({ privacy_notice: { text_version: privacy }, family_visibility: { text_version: TEXT_VERSIONS.family_visibility } });
    // the codes come before the invite's claim is used up: a member's own session is enough to reach the check, but redeem_invite checks the invite first, so make one
    await db.exec(`insert into public.invites (group_id, token_hash, role, created_by, expires_at) values ('${w.g1}', sha256(convert_to('${token}', 'UTF8')), 'member', '${w.O.userId}', now() + interval '7 days')`);
    await db.exec(`delete from public.memberships where account_id = '${w.V.userId}'`);
    await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub)
      select '${w.V.email}', i.id, now() + interval '10 minutes', 'Vik Viewer', '${w.V.sub}' from public.invites i where i.token_hash = sha256(convert_to('${token}', 'UTF8'))`);
    const outdated = await redeem(w.V.accessToken, token, consent(OLD.privacy_notice));
    expect(outdated.status).toBe(409);
    expect(await outdated.json()).toEqual({ error: 'consent_outdated' });
    const missing = await redeem(w.V.accessToken, token, consent('privacy-deadbeef'));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'consent_missing' });
    expect(await db.rows(`select count(*)::int from public.memberships where account_id = '${w.V.userId}'`)).toEqual([['0']]);
  });

  it('STORY-110 create-profile: consent_outdated for a replaced text, consent_missing for one never published', async () => {
    const body = (textVersion: string) => ({ group_id: w.g1, full_name: 'Code Nani', date_of_birth: '1950-03-12', relationship: 'parent', consent: { text_version: textVersion, method: 'oral', attested: true } });
    const outdated = await call('create-profile', w.O, body(OLD.managed_adult));
    expect(outdated.status).toBe(409);
    expect(await outdated.json()).toEqual({ error: 'consent_outdated' });
    const missing = await call('create-profile', w.O, body('managed-deadbeef'));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'consent_missing' });
    expect(await db.rows(`select count(*)::int from public.profiles where full_name = 'Code Nani'`)).toEqual([['0']]);
  });
});
