// PROPOSED harness seeding for the slice 3 Maestro flows (android-qa, 20 Dec 2026). NOT wired into CI: devops owns scripts/ci/run-maestro.sh and
// scripts/ci/maestro-seed.ts and decides how (and whether) to call this. Nothing here has been run: there is no Docker, database or emulator
// in the QA container. Synthetic people only (example.test).
//
//   node e2e/support/seed-slice3.ts seed-unconfirmed   sister joined as a member, FS-1 NOT done (the age gate is closed for her)
//   node e2e/support/seed-slice3.ts seed-unchosen-look  as seed-unconfirmed, and her look (ui_mode_chosen_at) is not chosen: CM-1 follows FS-1 (STORY-072)
//   node e2e/support/seed-slice3.ts seed-owner-family  the seeded owner (the stand-in's "owner"), sister (member), brother (caregiver), and one
//                                                      child "Kiran Kid" added by brother and waiting for the owner's approval
//   node e2e/support/seed-slice3.ts seed-calm-family   as seed-owner-family (without the waiting child), and the owner and sister both chose the Calm look
//   node e2e/support/seed-slice3.ts seed-handover      owner, plus managed adult "Raj Rao" (no phone) and a handover invite for her new
//                                                      sign-in; prints HANDOVER_LINK=<origin>/join#t=<token> (nothing else on stdout)
//   node e2e/support/seed-slice3.ts seed-account-rights  as seed-owner-family (without the waiting child), plus the throwaway member "Sam Stranger" (stand-in identity
//                                                      "stranger"), whom STORY-088 deletes and then keeps again; STORY-087 signs in as brother
//   node e2e/support/seed-slice3.ts seed-activity      owner family and 50 + 10 extra activity entries (the 10 oldest are on page 2)
//
// Every command wipes the synthetic data first (resetSql), exactly as `maestro-seed.ts seed` does. Needs the same environment as seed-joined:
// SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and INVITE_ORIGIN for seed-handover.
// It assumes the amended slice 2 harness (docs/testing/s3-protected-amendments/amend.mjs applied): joinThroughFlow then confirms the member's age.
import { pathToFileURL } from 'node:url';
import { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';
import { joinThroughFlow, requireEnv } from './flow.ts';
import { IDENTITIES } from './standin-oidc.ts';
import { IDS, psqlDb, randomToken, resetSql, seedFamilySql, type Db } from './seed.ts';
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts); the functions int tests do not set this

/** Fixed ids, in the style of the pgTAP fixture (rls_fixture.psql), so nothing here depends on generated values. */
export const S3 = {
  kiranKid: '00000000-0000-0000-0000-0000000000c9',
  rajRao: '00000000-0000-0000-0000-0000000000c7',
} as const;
export const TEXT = { managed: 'managed-7fd51e33', parental: 'parental-a8bb4b97' } as const;

/** The two consent texts FS-4 and FS-6 record against must be published (seedFamilySql publishes only the two sign-in texts). */
export const publishManagedTextsSql = () => `
  insert into public.consent_text_versions (kind, text_version) values ('managed_adult', '${TEXT.managed}'), ('parental', '${TEXT.parental}') on conflict do nothing;`;

/**
 * The seeded owner IS the stand-in's "owner" (team lead decision, 20 Dec 2026): the seeded auth user gets the stand-in's email, a confirmed email and an
 * auth.identities row (provider google) for the stand-in's sub, so the real Auth sign-in finds the account. No trigger is bypassed and no roles are swapped.
 * (resetSql deletes every @example.test auth user, and the identity row goes with it.) The owner's age is already confirmed by seedFamilySql (slice 2 amendment).
 * Why every column below is set (android run 12): seedFamilySql inserts only (id, email), and GoTrue's own queries need more of that row. It looks a user up
 * with `instance_id = <nil uuid>` (models.FindUserByID) and scans aud, role and the five token and change columns into plain Go strings and the dates into
 * time.Time, so a row with NULLs there cannot be read: the sign-in answers an HTTP 5xx, which supabase-js raises as AuthRetryableFetchError and the app shows
 * as "You need internet to sign in". Users made by GoTrue itself (joinThroughFlow) always have these values.
 */
export const ownerIdentitySql = () => `
  update auth.users set
    instance_id = '00000000-0000-0000-0000-000000000000', aud = 'authenticated', role = 'authenticated',
    email = '${IDENTITIES.owner.email}', email_confirmed_at = now(), is_sso_user = false,
    confirmation_token = '', recovery_token = '', email_change_token_current = '', email_change_token_new = '', email_change = '',
    phone_change_token = '', phone_change = '', reauthentication_token = '',
    raw_app_meta_data = '{"provider": "google", "providers": ["google"]}'::jsonb,
    raw_user_meta_data = jsonb_build_object('name', '${IDENTITIES.owner.name}', 'email', '${IDENTITIES.owner.email}'),
    created_at = coalesce(created_at, now()), updated_at = now()
  where id = '${IDS.owner}';
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values ('${IDENTITIES.owner.sub}', '${IDS.owner}',
          jsonb_build_object('sub', '${IDENTITIES.owner.sub}', 'email', '${IDENTITIES.owner.email}', 'email_verified', true), 'google', now(), now(), now());`;

/**
 * STORY-088 "Keep my account": `record_my_consent_again` accepts only the newest published version of each text, and the app sends the versions it ships (CONSENT_VERSIONS).
 * The local database also publishes the harness's test versions (backend/supabase/seed.sql, seedFamilySql), which sort or date after them, so the app's agreement was refused
 * (consent_missing) and the steps started again. Test data only: this makes the app's two versions the current ones.
 */
export const appTextsCurrentSql = () => `
  insert into public.consent_text_versions (kind, text_version, published_at) values ('privacy_notice', '${CONSENT_VERSIONS.privacy_notice}', now()), ('family_visibility', '${CONSENT_VERSIONS.family_visibility}', now())
  on conflict (kind, text_version) do update set published_at = excluded.published_at;`;

/** STORY-100: reopen the age gate for one joined account (the harness's members normally have done FS-1). */
export const unconfirmAboutYouSql = (accountId: string) => `
  update public.accounts set age_confirmed_at = null where id = '${accountId}';
  update public.profiles set date_of_birth = null where account_id = '${accountId}';`;

/** A child added by a caregiver and waiting for the owner (fixture P_K: no approval columns, a live parental record). */
export const waitingChildSql = (creatorAccountId: string) => `
  insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
  values ('${S3.kiranKid}', '${IDS.group}', null, 'Kiran Kid', (current_date - interval '8 years')::date, '${creatorAccountId}', 'child', null, null);
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values ('${creatorAccountId}', '${S3.kiranKid}', 'parental', 'parent', '${TEXT.parental}', 'button', now());`;

/** A managed adult with a live agreement (fixture P_X), added by the owner; "12 3 1950" is what FS-1 must show after the handover. */
export const managedAdultSql = (creatorAccountId: string) => `
  insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
  values ('${S3.rajRao}', '${IDS.group}', null, 'Raj Rao', '1950-03-12', '${creatorAccountId}', 'parent', null, null);
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values ('${creatorAccountId}', '${S3.rajRao}', 'managed_adult', 'caregiver_on_behalf', '${TEXT.managed}', 'oral', now());`;

export const handoverInviteSql = (token: string, createdBy: string) => {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) throw new Error('token must be base64url');
  return `
  insert into public.invites (group_id, token_hash, role, created_by, expires_at, claim_profile_id, adult_confirmed_at)
  values ('${IDS.group}', sha256(convert_to('${token}', 'UTF8')), 'member', '${createdBy}', now() + interval '7 days', '${S3.rajRao}', now());`;
};

/** STORY-071 AC2: 50 newest entries "<owner> invited someone", then 10 older ones "<owner> made <sister> a Caregiver" that only page 2 holds. */
export const activitySql = (actorId: string, targetId: string) => `
  insert into public.activity_log (group_id, actor_account_id, action, at)
  select '${IDS.group}', '${actorId}', 'invite', now() - (g || ' minutes')::interval from generate_series(1, 50) g;
  insert into public.activity_log (group_id, actor_account_id, action, at, target_account_id, old_role, new_role)
  select '${IDS.group}', '${actorId}', 'role_change', now() - interval '2 days' - (g || ' minutes')::interval, '${targetId}', 'member', 'caregiver' from generate_series(1, 10) g;`;

/** `withSister: false` leaves sister unjoined (the handover seed gives her identity to a new sign-in). */
export async function ownerFamily(db: Db, withSister = true, sisterRole: 'member' | 'caregiver' = 'member'): Promise<{ owner: string; sister: string; brother: string }> {
  requireEnv();
  await db.exec(resetSql());
  await db.exec(seedFamilySql());
  await db.exec(publishManagedTextsSql());
  await db.exec(ownerIdentitySql());
  const sister = withSister ? (await joinThroughFlow(db, 'sister', sisterRole)).userId : '';
  const brother = await joinThroughFlow(db, 'brother', 'caregiver');
  return { owner: IDS.owner, sister, brother: brother.userId };
}

export async function run(cmd: string, db: Db): Promise<void> {
  if (cmd === 'seed-unconfirmed') {
    requireEnv();
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    const sister = await joinThroughFlow(db, 'sister', 'member');
    await db.exec(unconfirmAboutYouSql(sister.userId));
  } else if (cmd === 'seed-unchosen-look') {
    // STORY-072: like seed-unconfirmed, and her look has not been chosen either (the harness trigger of amend-look-harness.mjs sets it on creation)
    requireEnv();
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    const sister = await joinThroughFlow(db, 'sister', 'member');
    await db.exec(unconfirmAboutYouSql(sister.userId));
    await db.exec(`update public.accounts set ui_mode = 'standard', ui_mode_chosen_at = null where id = '${sister.userId}'`);
  } else if (cmd === 'seed-owner-family') {
    const f = await ownerFamily(db);
    await db.exec(waitingChildSql(f.brother));
  } else if (cmd === 'seed-calm-family') {
    // Font-scale screenshots (STORY-068, 087, 090): owner, sister (member) and brother (caregiver); owner and sister are in Calm, the look chosen.
    const f = await ownerFamily(db);
    await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id in ('${f.owner}', '${f.sister}')`);
  } else if (cmd === 'seed-handover') {
    const origin = (process.env.INVITE_ORIGIN ?? '').replace(/\/$/, '');
    if (!origin) throw new Error('INVITE_ORIGIN is not set');
    const f = await ownerFamily(db, false);
    await db.exec(managedAdultSql(f.owner));
    const token = randomToken();
    await db.exec(handoverInviteSql(token, f.owner));
    console.log(`HANDOVER_LINK=${origin}/join#t=${token}`);
  } else if (cmd === 'seed-account-rights') {
    // STORY-087 and 088 on Android. The account that asks to be deleted is one that no other flow signs in to; a member with no managed profile may ask (AC10 does not apply).
    await ownerFamily(db);
    await joinThroughFlow(db, 'stranger', 'member');
    await db.exec(appTextsCurrentSql()); // after the joins, which record the harness's own versions
  } else if (cmd === 'seed-activity') {
    const f = await ownerFamily(db);
    await db.exec(activitySql(f.owner, f.sister));
  } else {
    throw new Error('usage: seed-slice3.ts seed-unconfirmed | seed-unchosen-look | seed-owner-family | seed-calm-family | seed-handover | seed-account-rights | seed-activity');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
