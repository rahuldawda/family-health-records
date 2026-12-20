// PROPOSED harness seeding for the slice 3 Maestro flows (android-qa, 20 Dec 2026). NOT wired into CI: devops owns scripts/ci/run-maestro.sh and
// scripts/ci/maestro-seed.ts and decides how (and whether) to call this. Nothing here has been run: there is no Docker, database or emulator
// in the QA container. Synthetic people only (example.test).
//
//   node e2e/support/seed-slice3.ts seed-unconfirmed   sister joined as a member, FS-1 NOT done (the age gate is closed for her)
//   node e2e/support/seed-slice3.ts seed-owner-family  owner (stand-in identity "owner"), sister (member), brother (caregiver), and one
//                                                      child "Kiran Kid" added by brother and waiting for the owner's approval
//   node e2e/support/seed-slice3.ts seed-handover      owner, plus managed adult "Raj Rao" (no phone) and a handover invite for her new
//                                                      sign-in; prints HANDOVER_LINK=<origin>/join#t=<token> (nothing else on stdout)
//   node e2e/support/seed-slice3.ts seed-activity      owner family and 50 + 10 extra activity entries (the 10 oldest are on page 2)
//
// Every command wipes the synthetic data first (resetSql), exactly as `maestro-seed.ts seed` does. Needs the same environment as seed-joined:
// SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and INVITE_ORIGIN for seed-handover.
// It assumes the amended slice 2 harness (docs/testing/s3-protected-amendments/amend.mjs applied): joinThroughFlow then confirms the member's age.
import { pathToFileURL } from 'node:url';
import { joinThroughFlow, requireEnv } from './flow.ts';
import { IDS, psqlDb, randomToken, resetSql, seedFamilySql, type Db } from './seed.ts';

/** Fixed ids, in the style of the pgTAP fixture (rls_fixture.psql), so nothing here depends on generated values. */
export const S3 = {
  kiranKid: '00000000-0000-0000-0000-0000000000c9',
  rajRao: '00000000-0000-0000-0000-0000000000c7',
} as const;
export const TEXT = { managed: 'managed-985a8bdb', parental: 'parental-2ce4c48d' } as const;

/** The two consent texts FS-4 and FS-6 record against must be published (seedFamilySql publishes only the two sign-in texts). */
export const publishManagedTextsSql = () => `
  insert into public.consent_text_versions (kind, text_version) values ('managed_adult', '${TEXT.managed}'), ('parental', '${TEXT.parental}') on conflict do nothing;`;

/**
 * The stand-in identity "owner" cannot be the seeded owner (seeded as owner-seed@example.test, which no identity maps to). So "owner" joins through the
 * real flow as a caregiver, then the roles are swapped. UNVERIFIED: that no trigger blocks a direct role update (session_replication_role = replica
 * is used to be safe; the connection must be a superuser, as the CI database URL is). A cleaner alternative to check first: give the seeded owner
 * the email owner@example.test, email_confirmed_at = now() and an auth.identities row for the stand-in's sub, so that the stand-in sign-in finds the account.
 * The seeded owner stays in the family as "Seed Admin" (a caregiver with no one signing in as them): flows never assert a head count.
 */
export const promoteOwnerIdentitySql = (ownerAccountId: string) => `
  begin;
  set local session_replication_role = replica;
  update public.memberships set role = 'caregiver' where account_id = '${IDS.owner}';
  update public.memberships set role = 'owner' where account_id = '${ownerAccountId}';
  update public.profiles set full_name = 'Seed Admin' where id = '${IDS.ownerProfile}';
  update public.accounts set display_name = 'Seed Admin' where id = '${IDS.owner}';
  commit;`;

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
async function ownerFamily(db: Db, withSister = true): Promise<{ owner: string; sister: string; brother: string }> {
  requireEnv();
  await db.exec(resetSql());
  await db.exec(seedFamilySql());
  await db.exec(publishManagedTextsSql());
  const owner = await joinThroughFlow(db, 'owner', 'caregiver');
  await db.exec(promoteOwnerIdentitySql(owner.userId));
  const sister = withSister ? (await joinThroughFlow(db, 'sister', 'member')).userId : '';
  const brother = await joinThroughFlow(db, 'brother', 'caregiver');
  return { owner: owner.userId, sister, brother: brother.userId };
}

export async function run(cmd: string, db: Db): Promise<void> {
  if (cmd === 'seed-unconfirmed') {
    requireEnv();
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    const sister = await joinThroughFlow(db, 'sister', 'member');
    await db.exec(unconfirmAboutYouSql(sister.userId));
  } else if (cmd === 'seed-owner-family') {
    const f = await ownerFamily(db);
    await db.exec(waitingChildSql(f.brother));
  } else if (cmd === 'seed-handover') {
    const origin = (process.env.INVITE_ORIGIN ?? '').replace(/\/$/, '');
    if (!origin) throw new Error('INVITE_ORIGIN is not set');
    const f = await ownerFamily(db, false);
    await db.exec(managedAdultSql(f.owner));
    const token = randomToken();
    await db.exec(handoverInviteSql(token, f.owner));
    console.log(`HANDOVER_LINK=${origin}/join#t=${token}`);
  } else if (cmd === 'seed-activity') {
    const f = await ownerFamily(db);
    await db.exec(activitySql(f.owner, f.sister));
  } else {
    throw new Error('usage: seed-slice3.ts seed-unconfirmed | seed-owner-family | seed-handover | seed-activity');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
