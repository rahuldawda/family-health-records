// Track B seeds (slices 5 and 6). S5-B3 (STORY-051, STORY-080): the emergency card flows of e2e/mobile. Every command wipes the synthetic data first (as seed-slice3.ts does) and needs the
// same environment (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Cards are inserted as the table owner (the guard trigger then keeps the given values).
// Only invented values: names, phone numbers and medical entries here are not anyone's. The ids and names the flows need are printed as NAME=value lines (nothing else is printed).
//   node e2e/support/seed-s5b.ts seed-emergency-offline        owner, sister (caregiver), brother (caregiver). sister has her own card and manages MANAGED_ID (card); OTHER_ID is the owner's profile, with a card
//                                                              sister does not manage. Prints MANAGED_ID, OTHER_ID, OTHER_NAME. WHO is sister.
//   node e2e/support/seed-s5b.ts seed-emergency-alone          the owner alone, with a card (the single-card rule). WHO is owner.
//   node e2e/support/seed-s5b.ts seed-emergency-standard       owner, sister (member, card), brother (caregiver, card), Standard look. Prints PERSON_ID (sister's profile). WHO is brother.
//   node e2e/support/seed-s5b.ts seed-emergency-calm           as -standard, and brother chose the Calm look.
//   node e2e/support/seed-s5b.ts seed-summary / seed-summary-calm   S5-B8: owner (WHO owner, Standard or Calm look) whose own person holds the summary data, and the managed adult "Mani Many" (seven out of range, eight latest); prints OUT_CODE ... (see runSummary).
//   node e2e/support/seed-s5b.ts seed-trends                  S5-B7 (STORY-026, 027, 084, 094): owner (WHO=owner), sister (member), brother (caregiver) and the managed adult "Raj Rao". The owner's own profile holds the
//                                                              synthetic lipid history 2014 to 2026 (see TRENDS below), Raj Rao a few values of his own. Prints MAIN_NAME, OTHER_NAME, OTHER_ID.
//   node e2e/support/seed-s5b.ts seed-trends-calm             as seed-trends, and the owner chose the Calm look.
//   node e2e/support/seed-s5b.ts seed-emergency-two-accounts   two families of one: the owner (card names a contact) and sister (her own family, own card). Prints WHO_A, NAME_A, WHO_B.
import { pathToFileURL } from 'node:url';
import { IDS, FAMILY, TEXT_VERSIONS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts); the functions int tests do not set this
import { IDENTITIES } from './standin-oidc.ts';
import { mainTrendData, otherTrendData, trendDataSql, NS } from './seed-trends-data.ts';
import { ownerFamily, ownerIdentitySql, publishManagedTextsSql, managedAdultSql, S3 } from './seed-slice3.ts';
import { DATA, NAMES, NS as SUMMARY_NS, dataSql, expectedSummary } from '../web/support/summary-data.ts';

interface Card { blood: string; allergy: string; contact?: { name: string; relationship: string; phone: string } }

/** `profile` is a SQL expression for the profile id. */
const cardSql = (profile: string, c: Card) => `
  insert into public.emergency_cards (profile_id, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at)
  values (${profile}, '${c.blood}', array['${c.allergy}'], array['Test condition'], array['Test medicine'],
          ${c.contact ? `'${c.contact.name}', '${c.contact.relationship}', '${c.contact.phone}', now()` : 'null, null, null, null'});`;
const ownProfile = (accountId: string) => `(select own_profile_id from public.memberships where account_id = '${accountId}')`;
const lit = (id: string) => `'${id}'`;

/** A second, separate family of one for the stand-in identity `sister` (STORY-080: a different account on the same phone, who shares no family with the first). Mirrors
 *  seedFamilySql (the family of the owner) and ownerIdentitySql (so the real Auth sign-in finds the account). Invented ids. */
const SISTER_SOLO = { account: '00000000-0000-0000-0000-0000000000a2', group: '00000000-0000-0000-0000-0000000000b2', profile: '00000000-0000-0000-0000-0000000000c2' } as const;
const soloSisterSql = () => `
  insert into auth.users (id, email) values ('${SISTER_SOLO.account}', 'sister-seed@example.test');
  insert into public.accounts (id, display_name, age_confirmed_at) values ('${SISTER_SOLO.account}', '${IDENTITIES.sister!.name}', now());
  insert into public.groups (id, name, created_by) values ('${SISTER_SOLO.group}', '${FAMILY.name} two', '${SISTER_SOLO.account}');
  insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('${SISTER_SOLO.profile}', '${SISTER_SOLO.group}', '${SISTER_SOLO.account}', '${IDENTITIES.sister!.name}', '1980-06-01');
  insert into public.memberships (account_id, group_id, role, own_profile_id) values ('${SISTER_SOLO.account}', '${SISTER_SOLO.group}', 'owner', '${SISTER_SOLO.profile}');
  insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values
    ('${SISTER_SOLO.account}', 'privacy_notice', 'self', '${TEXT_VERSIONS.privacy_notice}', 'button', now()),
    ('${SISTER_SOLO.account}', 'family_visibility', 'self', '${TEXT_VERSIONS.family_visibility}', 'button', now());
  update auth.users set
    instance_id = '00000000-0000-0000-0000-000000000000', aud = 'authenticated', role = 'authenticated',
    email = '${IDENTITIES.sister!.email}', email_confirmed_at = now(), is_sso_user = false,
    confirmation_token = '', recovery_token = '', email_change_token_current = '', email_change_token_new = '', email_change = '',
    phone_change_token = '', phone_change = '', reauthentication_token = '',
    raw_app_meta_data = '{"provider": "google", "providers": ["google"]}'::jsonb,
    raw_user_meta_data = jsonb_build_object('name', '${IDENTITIES.sister!.name}', 'email', '${IDENTITIES.sister!.email}'),
    created_at = coalesce(created_at, now()), updated_at = now()
  where id = '${SISTER_SOLO.account}';
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values ('${IDENTITIES.sister!.sub}', '${SISTER_SOLO.account}',
          jsonb_build_object('sub', '${IDENTITIES.sister!.sub}', 'email', '${IDENTITIES.sister!.email}', 'email_verified', true), 'google', now(), now(), now());`;

export { reportId, reportSql, reportActivitySql, yearsSeed, manySql, type ReportSeed } from './reports-seed.ts';
import { reportId, reportSql, reportActivitySql, yearsSeed, manySql } from './reports-seed.ts';
export * from './seed-trends-data.ts';

export async function run(cmd: string, db: Db): Promise<void> {
  if (cmd === 'seed-summary' || cmd === 'seed-summary-calm') return runSummary(cmd, db);
  if (cmd === 'seed-emergency-offline') {
    const f = await ownerFamily(db, true, 'caregiver');
    await db.exec(managedAdultSql(f.sister)); // "Raj Rao", managed by sister, S3.rajRao
    await db.exec(cardSql(lit(IDS.ownerProfile), { blood: 'A+', allergy: 'Test dust' }));
    await db.exec(cardSql(ownProfile(f.sister), { blood: 'O+', allergy: 'Test pollen' }));
    await db.exec(cardSql(lit(S3.rajRao), { blood: 'B+', allergy: 'Test nuts', contact: { name: 'Test Contact One', relationship: 'Son', phone: '+91 90000 00001' } }));
    console.log(`MANAGED_ID=${S3.rajRao}`);
    console.log(`OTHER_ID=${IDS.ownerProfile}`);
    console.log('OTHER_NAME=Olive Owner');
  } else if (cmd === 'seed-emergency-alone') {
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    await db.exec(publishManagedTextsSql());
    await db.exec(ownerIdentitySql());
    await db.exec(cardSql(lit(IDS.ownerProfile), { blood: 'A+', allergy: 'Test dust' }));
  } else if (cmd === 'seed-emergency-standard' || cmd === 'seed-emergency-calm') {
    const f = await ownerFamily(db, true, 'member');
    await db.exec(cardSql(ownProfile(f.sister), { blood: 'O+', allergy: 'Test pollen', contact: { name: 'Test Contact Two', relationship: 'Cousin', phone: '+91 90000 00003' } }));
    await db.exec(cardSql(ownProfile(f.brother), { blood: 'AB+', allergy: 'Test grass' }));
    if (cmd === 'seed-emergency-calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${f.brother}'`);
    const rows = await db.rows(`select ${ownProfile(f.sister)}::text`);
    console.log(`PERSON_ID=${rows[0]![0]}`);
  } else if (cmd === 'seed-trends' || cmd === 'seed-trends-calm') {
    // owner (own profile = the main person), sister (member), brother (caregiver) and the managed adult Raj Rao, managed by sister
    const f = await ownerFamily(db, true, 'member');
    await db.exec(managedAdultSql(f.sister));
    await db.exec(trendDataSql(mainTrendData(), { profile: IDS.ownerProfile, uploader: f.owner, ns: NS.main }));
    await db.exec(trendDataSql(otherTrendData(), { profile: S3.rajRao, uploader: f.owner, ns: NS.other }));
    if (cmd === 'seed-trends-calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${f.owner}'`);
    console.log('MAIN_NAME=Olive Owner');
    console.log('OTHER_NAME=Raj Rao');
    console.log(`OTHER_ID=${S3.rajRao}`);
  } else if (cmd === 'seed-emergency-two-accounts') {
    // two families of one, so the single-card rule opens each card at once: A is the owner (the card names a contact), B is sister in her own family
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    await db.exec(publishManagedTextsSql());
    await db.exec(ownerIdentitySql());
    await db.exec(soloSisterSql());
    await db.exec(cardSql(lit(IDS.ownerProfile), { blood: 'A+', allergy: 'Test dust', contact: { name: 'Chandra Testcontact', relationship: 'Aunt', phone: '+91 90000 00002' } }));
    await db.exec(cardSql(lit(SISTER_SOLO.profile), { blood: 'O+', allergy: 'Test pollen' }));
    console.log('WHO_A=owner');
    console.log('NAME_A=Chandra Testcontact');
    console.log('WHO_B=sister');
  } else if (cmd === 'seed-reports') {
    // S5-B9 Maestro and web: the owner (WHO owner) has the reports of yearsSeed; sister (member) has a report of her own. Prints OWNER_NAME, SISTER_NAME and the ids tests name.
    const f = await ownerFamily(db, true, 'member');
    await db.exec(yearsSeed(lit(IDS.ownerProfile), lit(IDS.owner)).map(reportSql).join('\n'));
    await db.exec(reportSql({ key: 'sister-own', profile: ownProfile(f.sister), uploader: lit(f.sister), date: '2025-02-02', lab: 'Sample Path Labs', addedAt: '2026-01-08T10:00:00Z' }));
    await db.exec(`delete from public.activity_log;`);
    console.log('OWNER_NAME=Olive Owner');
    console.log(`REPORT_NEW=${reportId('y2026-new')}`);
    console.log(`REPORT_TRASHED=${reportId('trashed')}`);
  } else if (cmd === 'seed-reports-many') {
    await ownerFamily(db, true, 'member');
    await db.exec(manySql(lit(IDS.ownerProfile), lit(IDS.owner)));
    await db.exec(`delete from public.activity_log;`);
    console.log('COUNT=121');
  } else if (cmd === 'seed-reports-activity') {
    // S5-B9 STORY-071 AC3: one report still present (R1), one in Trash (R2), one purged (R3: no row), a membership row. WHO is owner. Prints OWNER_NAME.
    const f = await ownerFamily(db, true, 'member');
    const profile = lit(IDS.ownerProfile);
    await db.exec([
      reportSql({ key: 'act-present', profile, uploader: lit(IDS.owner), date: '2026-03-14', addedAt: '2026-03-15T05:00:00Z' }),
      reportSql({ key: 'act-trashed', profile, uploader: lit(IDS.owner), date: '2026-02-14', type: 'bill', addedAt: '2026-02-15T05:00:00Z', trashedAt: '2026-12-10T10:00:00Z' }),
    ].join('\n'));
    // the purged document has no row any more: only the log entry remains (document_id is not a foreign key)
    await db.exec(`delete from public.activity_log;
      insert into public.activity_log (group_id, actor_account_id, action, at, profile_id, document_id) values ('${IDS.group}', '${IDS.owner}', 'upload', '2026-12-12T09:00:00Z', ${profile}, '${reportId('act-purged')}');
      insert into public.activity_log (group_id, actor_account_id, action, at, target_account_id) values ('${IDS.group}', '${f.sister}', 'join', '2026-12-01T09:00:00Z', '${f.sister}');`);
    await db.exec([
      reportActivitySql({ group: IDS.group, actor: IDS.owner, action: 'upload', documentKey: 'act-present', profile, at: '2026-12-11T09:00:00Z' }),
      reportActivitySql({ group: IDS.group, actor: IDS.owner, action: 'upload', documentKey: 'act-trashed', profile, at: '2026-12-10T09:00:00Z' }),
      reportActivitySql({ group: IDS.group, actor: null, action: 'purge', documentKey: 'act-purged', profile, at: '2026-12-13T09:00:00Z' }),
    ].join('\n'));
    console.log('OWNER_NAME=Olive Owner');
  } else {
    throw new Error('usage: seed-s5b.ts seed-reports | seed-reports-many | seed-reports-activity | seed-emergency-offline | seed-emergency-alone | seed-emergency-standard | seed-emergency-calm | seed-trends | seed-trends-calm | seed-emergency-two-accounts');
  }
}

/** S5-B8 (STORY-028): the owner's own person holds the "main" summary data (out-of-range cards and latest results), and the managed adult "Mani Many" holds seven out-of-range and eight latest cards (both caps crossed). WHO is owner.
 *  Prints NAME=value lines the flows read: OUT_CODE and OUT_VALUE (the first Out of range card of the owner), LATEST_CODE and LATEST_VALUE (the first Latest results card), BIG_CODE and BIG_VALUE (the card with the longest number),
 *  MANY_NAME, MANY_OUT_TOTAL, MANY_LATEST_TOTAL, MANY_OUT_HIDDEN_CODE (the first out-of-range card behind "Show all"). Numbers come from core's build over the seeded rows (summary-data.ts), never typed here. */
async function runSummary(cmd: string, db: Db): Promise<void> {
  const f = await ownerFamily(db, true, 'member');
  const many = '00000000-0000-0000-0000-0000000000d5';
  await db.exec(`
    insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
    values ('${many}', '${IDS.group}', null, '${NAMES.many}', '1950-03-12', '${f.owner}', 'parent', null, null);
    insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
    values ('${f.owner}', '${many}', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', now());
    update public.accounts set ui_mode = '${cmd === 'seed-summary-calm' ? 'calm' : 'standard'}', ui_mode_chosen_at = now() where id = '${f.owner}';`);
  await db.exec(dataSql(DATA.main(), { profile: IDS.ownerProfile, uploader: f.owner, ns: SUMMARY_NS.main }));
  await db.exec(dataSql(DATA.many(), { profile: many, uploader: f.owner, ns: SUMMARY_NS.many }));
  const main = expectedSummary(DATA.main(), SUMMARY_NS.main);
  const big = [...main.outAll, ...main.latestAll].reduce((a, c) => (c.valueText.length > a.valueText.length ? c : a));
  const m = expectedSummary(DATA.many(), SUMMARY_NS.many);
  const lines = {
    OUT_CODE: main.out[0]!.code, OUT_VALUE: main.out[0]!.valueText, LATEST_CODE: main.latest[0]!.code, LATEST_VALUE: main.latest[0]!.valueText, BIG_CODE: big.code, BIG_VALUE: big.valueText,
    MANY_NAME: NAMES.many, MANY_OUT_TOTAL: String(m.outAll.length), MANY_LATEST_TOTAL: String(m.latestAll.length), MANY_OUT_HIDDEN_CODE: m.outAll[m.out.length]!.code, MANY_LATEST_HIDDEN_CODE: m.latestAll[m.latest.length]!.code,
  };
  for (const [k, v] of Object.entries(lines)) console.log(`${k}=${v}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
