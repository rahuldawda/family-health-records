// STORY-065 AC1, AC2, AC4-AC7, AC9 through the real Edge Functions (docs/testing/SLICE3_ACCEPTANCE.md sections 3.7 and 5).
//   POST create-invite {group_id, role, confirmed_adult: true, claim_profile_id}   -- the handover option of STORY-066's function
//        extra errors: 409 {error:'handover_invalid'} (no such profile, another family's, or it already has an account), 403 {error:'under_18'}
//   POST redeem-invite (slice 2) for a handover invite: 403 {error:'under_18'} when the claimed profile is under 18 at that moment
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openDb, preview, requireEnv, signIn, redeem, prepare, randomToken, mint, sha256hex } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { PEOPLE, buildWorld, call, joinWithToken, restoreWorld, type Person, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
// R13: a handover invite is bound to one Google email, so the person a test signs in as is one fixed identity (afterEach removes it) and the helper below types that email.
const HANDOVER_EMAIL = 'handover-person@example.test';
const person = (): Person => ({ email: HANDOVER_EMAIL, name: 'Handover Person', sub: 'slice3-sub-handover-person' });
afterEach(async () => {
  await db.exec(`delete from public.profiles where full_name like 'Handover %' or account_id in (select id from auth.users where email like 'handover-%@example.test'); delete from public.invite_claims where email like 'handover-%@example.test'; delete from auth.users where email like 'handover-%@example.test'`);
  await restoreWorld(db, w);
});

const managed = async (name = 'Handover Father', dob = '1950-03-12') =>
  (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', '${name}', '${dob}', '${w.C.userId}', 'parent') returning id`))[0]![0]!;
const handoverInvite = (who: Parameters<typeof call>[1], profileId: unknown, role = 'member', extra: Record<string, unknown> = {}) =>
  call('create-invite', who, { group_id: w.g1, role, confirmed_adult: true, claim_profile_id: profileId, handover_email: HANDOVER_EMAIL, ...extra });
const tokenOf = (link: string) => link.split('#t=')[1]!;

describe('STORY-065 handover over the real flow', () => {
  it('STORY-065 AC1 AC2 AC4 the owner invites "for" a managed adult; the new account takes the profile with the chosen role, and no profile is created', async () => {
    const x = await managed();
    const before = await db.rows(`select count(*) from public.profiles where group_id = '${w.g1}'`);
    const res = await handoverInvite(w.O, x, 'caregiver');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { invite_id: string; link: string };
    expect(await db.rows(`select claim_profile_id from public.invites where id = '${body.invite_id}'`)).toEqual([[x]]);
    const p = person();
    const joined = await joinWithToken(p, tokenOf(body.link), w.g1);
    expect(await db.rows(`select role, own_profile_id from public.memberships where account_id = '${joined.userId}'`)).toEqual([['caregiver', x]]);
    expect(await db.rows(`select account_id from public.profiles where id = '${x}'`)).toEqual([[joined.userId]]);
    expect(await db.rows(`select count(*) from public.profiles where group_id = '${w.g1}'`)).toEqual(before);
    expect(await db.rows(`select managed_by from public.profiles where id = '${x}'`)).toEqual([[w.C.userId]]);
  });

  it('STORY-065 AC3 AC7 the profile id and the records that point to it are unchanged, and one handover entry (ids only) is written', async () => {
    const x = await managed();
    const consentBefore = await db.rows(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${x}', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral') returning id`);
    const body = (await (await handoverInvite(w.O, x)).json()) as { link: string; invite_id: string };
    const joined = await joinWithToken(person(), tokenOf(body.link), w.g1);
    expect(await db.rows(`select id from public.consent_records where subject_profile_id = '${x}'`)).toEqual(consentBefore);
    const entries = await db.rows(`select action, actor_account_id, group_id, profile_id, invite_id, target_account_id, document_id, old_role, new_role from public.activity_log where action in ('handover', 'join') order by action`);
    expect(entries).toEqual([
      ['handover', joined.userId, w.g1, x, body.invite_id, '', '', '', ''],
      ['join', joined.userId, w.g1, '', body.invite_id, '', '', '', ''],
    ]);
  });

  it('STORY-065 AC8 FS-1 is prefilled with the saved name and date of birth, and saving them keeps the same profile', async () => {
    const x = await managed('Handover Elder', '1950-03-12');
    const body = (await (await handoverInvite(w.O, x)).json()) as { link: string };
    const joined = await joinWithToken(person(), tokenOf(body.link), w.g1);
    const about = await call('get-about-you', joined, {});
    expect(await about.json()).toEqual({ full_name: 'Handover Elder', date_of_birth: '1950-03-12', confirmed: false });
    const saved = await call('save-about-you', joined, { full_name: 'Handover Elder', date_of_birth: '1950-03-12' });
    expect(saved.status).toBe(200);
    expect(await db.rows(`select id from public.profiles where account_id = '${joined.userId}'`)).toEqual([[x]]);
  });

  it('STORY-065 AC5 a profile that already has an account, another family\'s, the owner\'s own, or nobody is refused with 409 handover_invalid and no invite row', async () => {
    const before = await db.rows(`select count(*) from public.invites`);
    const ownProfile = (await db.rows(`select id from public.profiles where account_id = '${w.C.userId}'`))[0]![0]!;
    const foreign = (await db.rows(`select id from public.profiles where account_id = '${w.O2.userId}'`))[0]![0]!;
    for (const target of [ownProfile, foreign, '00000000-0000-0000-0000-0000000000f9']) {
      const res = await handoverInvite(w.O, target);
      expect(res.status, target).toBe(409);
      expect(await res.json()).toEqual({ error: 'handover_invalid' });
    }
    expect(await db.rows(`select count(*) from public.invites`)).toEqual(before);
  });

  it('STORY-065 AC1 only the owner can create a handover invite: 403 for the others, 404 across families', async () => {
    const x = await managed();
    for (const who of [w.C, w.M, w.V]) expect((await handoverInvite(who, x)).status, who.name).toBe(403);
    expect((await handoverInvite(w.O2, x)).status).toBe(404);
    expect(await db.rows(`select count(*) from public.invites where claim_profile_id = '${x}'`)).toEqual([['0']]);
  });

  it('STORY-065 AC9 an invite for a profile under 18 is refused with 403 under_18 and no row; the boundary is the India date', async () => {
    const child = await managed('Handover Child', new Date(Date.now() + 330 * 60_000 - 5 * 365 * 86_400_000).toISOString().slice(0, 10));
    const res = await handoverInvite(w.O, child);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'under_18' });
    expect(await db.rows(`select count(*) from public.invites where claim_profile_id = '${child}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.profiles where id = '${child}' and account_id is null`)).toEqual([['1']]);
  });

  it('STORY-065 AC9 an invite made while the profile was an adult is refused at redeem when its date of birth is now under 18: no account, the profile stays managed', async () => {
    const x = await managed('Handover Edited');
    const body = (await (await handoverInvite(w.O, x)).json()) as { link: string };
    await db.exec(`update public.profiles set date_of_birth = '${new Date(Date.now() + 330 * 60_000 - 5 * 365 * 86_400_000).toISOString().slice(0, 10)}' where id = '${x}'`);
    const p = person();
    const token = tokenOf(body.link);
    const nonce = randomToken();
    const idTok = await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) });
    expect((await prepare(token, idTok, nonce)).status).toBe(200);
    const session = (await (await signIn(idTok, nonce)).json()) as { access_token: string; user: { id: string } };
    const res = await redeem(session.access_token, token);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'under_18' });
    expect(await db.rows(`select count(*) from public.accounts where id = '${session.user.id}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.memberships where account_id = '${session.user.id}'`)).toEqual([['0']]);
    expect(await db.rows(`select account_id is null from public.profiles where id = '${x}'`)).toEqual([['true']]);
  });

  it('STORY-065 AC6 an expired or used handover invite fails exactly as in STORY-067, and the profile stays managed', async () => {
    const x = await managed();
    const body = (await (await handoverInvite(w.O, x)).json()) as { link: string; invite_id: string };
    const token = tokenOf(body.link);
    await db.exec(`update public.invites set expires_at = now() - interval '1 second' where id = '${body.invite_id}'`);
    const pv = await preview(token);
    expect(pv.status).toBe(400);
    expect(await pv.json()).toEqual({ error: 'invite_unusable' });
    const p = person();
    const nonce = randomToken();
    const idTok = await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) });
    const prep = await prepare(token, idTok, nonce);
    expect(prep.status).toBe(410);
    expect(await prep.json()).toEqual({ error: 'invite_expired' });
    expect(await db.rows(`select account_id is null from public.profiles where id = '${x}'`)).toEqual([['true']]);
    await db.exec(`update public.invites set expires_at = now() + interval '1 day' where id = '${body.invite_id}'`);
    await joinWithToken(person(), token, w.g1);
    const again = await prepare(token, await mint({ email: PEOPLE.newbie.email, name: PEOPLE.newbie.name, sub: PEOPLE.newbie.sub, nonce: sha256hex(nonce) }), nonce);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'invite_used' });
  });

  it('STORY-065 the listing names the person an open handover invite is for', async () => {
    const x = await managed('Handover Listed');
    await handoverInvite(w.O, x, 'viewer');
    const list = (await (await call('list-invites', w.O, { group_id: w.g1 })).json()) as { invites: Array<{ for_name: string | null; role: string; status: string }> };
    expect(list.invites).toHaveLength(1);
    expect(list.invites[0]).toMatchObject({ for_name: 'Handover Listed', role: 'viewer', status: 'open' });
  });
});
