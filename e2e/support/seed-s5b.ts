// Track B seeds (slices 5 and 6). S5-B3 (STORY-051, STORY-080): the emergency card flows of e2e/mobile. Every command wipes the synthetic data first (as seed-slice3.ts does) and needs the
// same environment (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Cards are inserted as the table owner (the guard trigger then keeps the given values).
// Only invented values: names, phone numbers and medical entries here are not anyone's. The ids and names the flows need are printed as NAME=value lines (nothing else is printed).
//   node e2e/support/seed-s5b.ts seed-emergency-offline        owner, sister (caregiver), brother (caregiver). sister has her own card and manages MANAGED_ID (card); OTHER_ID is the owner's profile, with a card
//                                                              sister does not manage. Prints MANAGED_ID, OTHER_ID, OTHER_NAME. WHO is sister.
//   node e2e/support/seed-s5b.ts seed-emergency-alone          the owner alone, with a card (the single-card rule). WHO is owner.
//   node e2e/support/seed-s5b.ts seed-emergency-standard       owner, sister (member, card), brother (caregiver, card), Standard look. Prints PERSON_ID (sister's profile). WHO is brother.
//   node e2e/support/seed-s5b.ts seed-emergency-calm           as -standard, and brother chose the Calm look.
//   node e2e/support/seed-s5b.ts seed-emergency-two-accounts   two families of one: the owner (card names a contact) and sister (her own family, own card). Prints WHO_A, NAME_A, WHO_B.
import { pathToFileURL } from 'node:url';
import { IDS, FAMILY, TEXT_VERSIONS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { IDENTITIES } from './standin-oidc.ts';
import { ownerFamily, ownerIdentitySql, publishManagedTextsSql, managedAdultSql, S3 } from './seed-slice3.ts';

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


// ---------- S5-B9 (STORY-025, STORY-057 AC6, STORY-071): reports for the timeline, the report screen and Activity. Used by e2e/web (through reportsSeed) and e2e/mobile (seed-reports, below).
// Plan: docs/testing/s5/S5-B9.md "Seeds". Every id is derived from a key, so a test can name a row without reading the database: reportId('y2024-b').
import { createHash } from 'node:crypto';
export const reportId = (key: string): string => { const h = createHash('md5').update(`report-seed-${key}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`; };
const q = (v: string | null) => (v === null ? 'null' : `'${v.replace(/'/g, "''")}'`);
export interface ReportSeed {
  key: string; profile: string; /** SQL expression or literal id */ uploader: string | null;
  type?: string; date: string | null; lab?: string | null; doctor?: string | null;
  addedAt: string; trashedAt?: string; labels?: string[]; handwritten?: boolean; removedPages?: number; pages?: number;
  /** one lab_values row each: status, flag ('H' or 'L' for out of range), and the number */
  values?: Array<{ status: 'pending' | 'confirmed' | 'auto_accepted' | 'rejected'; flag?: 'H' | 'L' | null; marker?: string }>;
}
/** Inserts as the table owner (the insert trigger keeps the given uploader and created_at). The synthetic file is not in storage: only the open-file tests use fx01 through uploadFixtureSql. */
export const reportSql = (r: ReportSeed): string => {
  const hash = createHash('sha256').update(`report-seed-${r.key}`).digest('hex');
  const id = reportId(r.key);
  const vals = (r.values ?? []).map((v, i) => `insert into public.lab_values (id, document_id, profile_id, raw_text, marker_code, value_normalised, unit_normalised, ref_high, flag, verification_status)
      values ('${reportId(`${r.key}-v${i}`)}', '${id}', ${r.profile}, 'Synthetic value', '${v.marker ?? 'CHOL_TOTAL'}', ${v.flag === 'H' ? 250 : v.flag === 'L' ? 30 : 150}, 'mg/dL', 200, ${q(v.flag ?? null)}, '${v.status}');`).join('\n');
  return `
  insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, doctor, labels, is_handwritten, removed_page_count, page_count, sha256, source_sha256, mime_type, size_bytes, status, created_at, deleted_at, deleted_by)
  values ('${id}', ${r.profile}, ${r.uploader ? r.uploader : 'null'}, '${r.type ?? 'lab_report'}', ${q(r.date)}, ${q(r.lab ?? null)}, ${q(r.doctor ?? null)}, array[${(r.labels ?? []).map((l) => q(l)).join(',')}]::text[],
          ${r.handwritten === true}, ${r.removedPages ?? 0}, ${r.pages ?? 1}, '${hash}', '${hash}', 'application/pdf', 1000, 'ready', '${r.addedAt}', ${r.trashedAt ? q(r.trashedAt) : 'null'}, ${r.trashedAt && r.uploader ? r.uploader : 'null'});
  ${vals}`;
};
/** One activity row about a report (ids only, as the app writes them). `profile` and `actor` are SQL expressions. */
export const reportActivitySql = (o: { group: string; actor: string | null; action: string; documentKey: string; profile: string; at: string }): string =>
  `insert into public.activity_log (group_id, actor_account_id, action, at, profile_id, document_id) values ('${o.group}', ${o.actor ? `'${o.actor}'` : 'null'}, '${o.action}', '${o.at}', ${o.profile}, '${reportId(o.documentKey)}');`;
/** The reports of one person for STORY-025: the story's four dates over three years, an undated one, a same-date pair, a trashed one, and the chips. Keys are stable. */
export const yearsSeed = (profile: string, uploader: string | null): ReportSeed[] => [
  { key: 'y2026-new', profile, uploader, date: '2026-06-14', lab: 'Example Diagnostics Lab', addedAt: '2026-06-15T05:00:00Z', values: [{ status: 'confirmed', flag: 'H' }, { status: 'confirmed', flag: 'H' }, { status: 'confirmed' }, { status: 'pending' }] },
  { key: 'y2024-b', profile, uploader, date: '2024-07-10', lab: 'Sample Path Labs', type: 'prescription', addedAt: '2026-01-02T10:00:00Z' },
  { key: 'y2024-a', profile, uploader, date: '2024-01-05', lab: 'Fictional Health Centre', type: 'bill', addedAt: '2026-01-03T10:00:00Z', handwritten: true },
  { key: 'y2019-early', profile, uploader, date: '2019-11-20', lab: 'Example Diagnostics Lab', addedAt: '2026-01-04T10:00:00Z' },
  { key: 'y2019-late', profile, uploader, date: '2019-11-20', lab: 'Example Diagnostics Lab', addedAt: '2026-01-05T10:00:00Z', values: [{ status: 'pending' }, { status: 'pending' }] },
  { key: 'y2016', profile, uploader, date: '2016-03-01', lab: null, type: 'imaging_report', addedAt: '2026-01-01T10:00:00Z', removedPages: 2, pages: 3, labels: ['not_optimised'] },
  { key: 'undated', profile, uploader, date: null, lab: 'Example Diagnostics Lab', type: 'other', addedAt: '2026-01-06T10:00:00Z' },
  { key: 'trashed', profile, uploader, date: '2025-05-05', lab: 'Example Diagnostics Lab', addedAt: '2026-01-07T10:00:00Z', trashedAt: '2026-12-10T10:00:00Z' },
];
/** 121 reports across 2012 to 2026 for paging: 120 on one day (the keyset test) are on 2025-06-01, the rest spread over the other years. */
export const manySql = (profile: string, uploader: string | null): string => `
  insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, sha256, source_sha256, mime_type, size_bytes, status, created_at)
  select md5('report-seed-many-' || g)::uuid, ${profile}, ${uploader ?? 'null'}, 'lab_report',
         case when g <= 120 then date '2025-06-01' else date '2012-01-01' end, 'Example Diagnostics Lab',
         lpad(to_hex(g), 64, '0'), lpad(to_hex(g), 64, '0'), 'application/pdf', 1000, 'ready',
         timestamptz '2026-02-01 00:00+00' + g * interval '1 second'
    from generate_series(1, 121) g;`;

export async function run(cmd: string, db: Db): Promise<void> {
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
    throw new Error('usage: seed-s5b.ts seed-reports | seed-reports-many | seed-reports-activity | seed-emergency-offline | seed-emergency-alone | seed-emergency-standard | seed-emergency-calm | seed-emergency-two-accounts');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
