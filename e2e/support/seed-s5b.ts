// Track B seeds (slices 5 and 6). S5-B3 (STORY-051, STORY-080): the emergency card flows of e2e/mobile. Every command wipes the synthetic data first (as seed-slice3.ts does) and needs the
// same environment (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Cards are inserted as the table owner (the guard trigger then keeps the given values).
// Only invented values: names, phone numbers and medical entries here are not anyone's. The ids and names the flows need are printed as NAME=value lines (nothing else is printed).
//   node e2e/support/seed-s5b.ts seed-emergency-offline        owner, sister (caregiver), brother (caregiver). sister has her own card and manages MANAGED_ID (card); OTHER_ID is the owner's profile, with a card
//                                                              sister does not manage. Prints MANAGED_ID, OTHER_ID, OTHER_NAME. WHO is sister.
//   node e2e/support/seed-s5b.ts seed-emergency-alone          the owner alone, with a card (the single-card rule). WHO is owner.
//   node e2e/support/seed-s5b.ts seed-emergency-standard       owner, sister (member, card), brother (caregiver, card), Standard look. Prints PERSON_ID (sister's profile). WHO is brother.
//   node e2e/support/seed-s5b.ts seed-emergency-calm           as -standard, and brother chose the Calm look.
//   node e2e/support/seed-s5b.ts seed-trends                  S5-B7 (STORY-026, 027, 084, 094): owner (WHO=owner), sister (member), brother (caregiver) and the managed adult "Raj Rao". The owner's own profile holds the
//                                                              synthetic lipid history 2014 to 2026 (see TRENDS below), Raj Rao a few values of his own. Prints MAIN_NAME, OTHER_NAME, OTHER_ID.
//   node e2e/support/seed-s5b.ts seed-trends-calm             as seed-trends, and the owner chose the Calm look.
//   node e2e/support/seed-s5b.ts seed-emergency-two-accounts   two families of one: the owner (card names a contact) and sister (her own family, own card). Prints WHO_A, NAME_A, WHO_B.
import { pathToFileURL } from 'node:url';
import { IDS, FAMILY, TEXT_VERSIONS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { IDENTITIES } from './standin-oidc.ts';
import { createHash } from 'node:crypto';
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

// ------------------------------------------------------------------------------------------------------------------------------------------------ S5-B7 trends data
// Synthetic values for the Trends tests (docs/testing/s5/S5-B7.md "Fixtures"): the rows the extraction would have stored (value normalised, the printed range as printed, flag, status),
// inserted as the table owner. Deterministic: fixed ids, fixed dates, no clock. Marker codes are the dictionary's (LDL_C, not LOINC). Nothing here is anyone's value.
// Specs read the expected points back through `chartRowsOf`, so a number is typed once, here.
export interface SeedDoc { key: string; date: string; lab: string }
export interface SeedValue {
  key: string; doc: string | null; marker: string; original: string; unitOriginal: string; norm: number; unitNorm: string;
  refText: string | null; low: number | null; high: number | null; flag: string | null; date: string; status: 'confirmed' | 'auto_accepted' | 'pending'; sourceDeleted?: boolean;
}
const hex = (n: number, w = 12) => n.toString(16).padStart(w, '0');
/** Ids are made up of fixed hex so a run never depends on generated values. `kind` 'd' documents, 'v' values. */
export const trendId = (kind: 'd' | 'v', n: number): string => `7${kind === 'd' ? 'd' : 'e'}000000-0000-4000-8000-${hex(n)}`;
export const TREND_YEARS = [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026] as const;
const dateOf = (y: number) => (y === 2026 ? '2026-03-14' : `${y}-06-15`);
const CHOL = [238, 232, 226, 221, 215, 209, 214, 205, 199, 196, 201, 207, 212];
const HDL = [38, 39, 41, 40, 42, 44, 43, 45, 46, 47, 45, 44, 42];
const LDL = [162, 158, 150, 146, 143.08, 132, 138, 128, 122, 118, 124, 130, 136];
/** The printed LDL range of a year: "under 100", but "under 130" on the reports of 2020 to 2022 (so the band changes twice: 2020 and 2023). */
const ldlHigh = (y: number) => (y >= 2020 && y <= 2022 ? 130 : 100);
export const TREND_MARKS = {
  /** the LDL of 2018 was printed in mmol/L: 3.7, stored as 143.08 mg/dL (STORY-094 AC2) */
  mmolYear: 2018, mmolPrinted: '3.7', mmolRangePrinted: '< 2.6',
  /** CHOL_TOTAL of 2016: its document is purged (document_id null), the value stays (STORY-084 AC1) */
  deletedYear: 2016,
  /** HDL_C of 2021 is auto_accepted: drawn hollow (STORY-026 AC6) */
  unverifiedYear: 2021,
  /** HDL_C of 2019 has no range on the report */
  noRangeYear: 2019,
  /** two reports on 2026-03-14 hold an LDL_C and a GLU_FASTING each (STORY-026 AC4) */
  sameDay: '2026-03-14',
  /** the canary only the main person has: TSH 2.71 on 2023-02-11 */
  canary: { marker: 'TSH', text: '2.71', date: '2023-02-11' },
} as const;

/** Documents and values of the main person (the owner's own profile in the web world and in seed-trends). */
export function mainTrendData(): { docs: SeedDoc[]; values: SeedValue[] } {
  const docs: SeedDoc[] = TREND_YEARS.map((y) => ({ key: `L${y}`, date: dateOf(y), lab: 'Sample Path Labs' }));
  docs.push({ key: 'B2026', date: '2026-03-14', lab: 'Second Lab' }, { key: 'T2023', date: '2023-02-11', lab: 'Thyroid Clinic' });
  const values: SeedValue[] = [];
  let n = 0;
  const add = (v: Omit<SeedValue, 'key'>) => values.push({ key: String(++n), ...v });
  TREND_YEARS.forEach((y, i) => {
    const d = dateOf(y); const doc = `L${y}`;
    const chol = CHOL[i]!; const hdl = HDL[i]!; const ldl = LDL[i]!;
    add({ doc: y === TREND_MARKS.deletedYear ? null : doc, sourceDeleted: y === TREND_MARKS.deletedYear, marker: 'CHOL_TOTAL', original: String(chol), unitOriginal: 'mg/dL', norm: chol, unitNorm: 'mg/dL', refText: '< 200', low: null, high: 200, flag: chol >= 200 ? 'H' : null, date: d, status: 'confirmed' });
    add({ doc, marker: 'HDL_C', original: String(hdl), unitOriginal: 'mg/dL', norm: hdl, unitNorm: 'mg/dL',
          refText: y === TREND_MARKS.noRangeYear ? null : '> 40', low: y === TREND_MARKS.noRangeYear ? null : 40, high: null, flag: y === TREND_MARKS.noRangeYear ? null : hdl <= 40 ? 'L' : null, date: d, status: y === TREND_MARKS.unverifiedYear ? 'auto_accepted' : 'confirmed' });
    if (y === TREND_MARKS.mmolYear) add({ doc, marker: 'LDL_C', original: TREND_MARKS.mmolPrinted, unitOriginal: 'mmol/L', norm: ldl, unitNorm: 'mg/dL', refText: TREND_MARKS.mmolRangePrinted, low: null, high: 2.6, flag: 'H', date: d, status: 'confirmed' });
    else add({ doc, marker: 'LDL_C', original: String(ldl), unitOriginal: 'mg/dL', norm: ldl, unitNorm: 'mg/dL', refText: `< ${ldlHigh(y)}`, low: null, high: ldlHigh(y), flag: ldl >= ldlHigh(y) ? 'H' : null, date: d, status: 'confirmed' });
  });
  // the same day, from a second report (STORY-026 AC4): LDL_C 141 and GLU_FASTING 112 beside the first report's 136 and 108
  add({ doc: 'B2026', marker: 'LDL_C', original: '141', unitOriginal: 'mg/dL', norm: 141, unitNorm: 'mg/dL', refText: '< 100', low: null, high: 100, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  add({ doc: 'L2026', marker: 'GLU_FASTING', original: '108', unitOriginal: 'mg/dL', norm: 108, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  add({ doc: 'B2026', marker: 'GLU_FASTING', original: '112', unitOriginal: 'mg/dL', norm: 112, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  add({ doc: 'L2024', marker: 'GLU_FASTING', original: '98', unitOriginal: 'mg/dL', norm: 98, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: null, date: '2024-06-15', status: 'confirmed' });
  add({ doc: 'L2025', marker: 'GLU_FASTING', original: '104', unitOriginal: 'mg/dL', norm: 104, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: 'H', date: '2025-06-15', status: 'confirmed' });
  // a different unit on the Sugar preset: HbA1c in % (two charts stacked, one per unit)
  add({ doc: 'L2025', marker: 'HBA1C', original: '6.1', unitOriginal: '%', norm: 6.1, unitNorm: '%', refText: '4.0 - 5.6', low: 4, high: 5.6, flag: 'H', date: '2025-06-15', status: 'confirmed' });
  add({ doc: 'L2026', marker: 'HBA1C', original: '6.3', unitOriginal: '%', norm: 6.3, unitNorm: '%', refText: '4.0 - 5.6', low: 4, high: 5.6, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  // the canary (only this person has TSH) and one more
  add({ doc: 'T2023', marker: 'TSH', original: TREND_MARKS.canary.text, unitOriginal: 'uIU/mL', norm: 2.71, unitNorm: 'uIU/mL', refText: '0.27 - 4.20', low: 0.27, high: 4.2, flag: null, date: TREND_MARKS.canary.date, status: 'confirmed' });
  add({ doc: 'L2026', marker: 'TSH', original: '3.1', unitOriginal: 'uIU/mL', norm: 3.1, unitNorm: 'uIU/mL', refText: '0.27 - 4.20', low: 0.27, high: 4.2, flag: null, date: '2026-03-14', status: 'confirmed' });
  // a value still waiting to be checked: never drawn, never listed as a test with results
  add({ doc: 'L2026', marker: 'TG', original: '168', unitOriginal: 'mg/dL', norm: 168, unitNorm: 'mg/dL', refText: '< 150', low: null, high: 150, flag: 'H', date: '2026-03-14', status: 'pending' });
  return { docs, values };
}
/** The values of a second person, with a canary (VITD_25OH 7777) that only this person has, and an LDL_C of its own. */
export function otherTrendData(): { docs: SeedDoc[]; values: SeedValue[] } {
  const docs: SeedDoc[] = [{ key: 'X1', date: '2025-01-10', lab: 'Other Lab' }, { key: 'X2', date: '2026-01-10', lab: 'Other Lab' }, { key: 'X3', date: '2024-05-05', lab: 'Other Lab' }];
  const values: SeedValue[] = [
    { key: 'x1', doc: 'X1', marker: 'LDL_C', original: '92', unitOriginal: 'mg/dL', norm: 92, unitNorm: 'mg/dL', refText: '< 100', low: null, high: 100, flag: null, date: '2025-01-10', status: 'confirmed' },
    { key: 'x2', doc: 'X2', marker: 'LDL_C', original: '95', unitOriginal: 'mg/dL', norm: 95, unitNorm: 'mg/dL', refText: '< 100', low: null, high: 100, flag: null, date: '2026-01-10', status: 'confirmed' },
    { key: 'x3', doc: 'X3', marker: 'VITD_25OH', original: String(OTHER_CANARY.text), unitOriginal: 'ng/mL', norm: 7777, unitNorm: 'ng/mL', refText: '30 - 100', low: 30, high: 100, flag: 'H', date: '2024-05-05', status: 'confirmed' },
  ];
  return { docs, values };
}
export const OTHER_CANARY = { marker: 'VITD_25OH', text: '7777' } as const;
/** Values that are all still waiting (person "waiting"): three pending, none checked. */
export function waitingTrendData(): { docs: SeedDoc[]; values: SeedValue[] } {
  const docs: SeedDoc[] = [{ key: 'W1', date: '2026-02-01', lab: 'Sample Path Labs' }];
  const row = (k: string, marker: string, v: number): SeedValue => ({ key: k, doc: 'W1', marker, original: String(v), unitOriginal: 'mg/dL', norm: v, unitNorm: 'mg/dL', refText: null, low: null, high: null, flag: null, date: '2026-02-01', status: 'pending' });
  return { docs, values: [row('w1', 'LDL_C', 120), row('w2', 'CHOL_TOTAL', 190), row('w3', 'HDL_C', 50)] };
}
/** A report that held no values the app could read (person "reports only"). */
export const readTrendDocs = (): SeedDoc[] => [{ key: 'R1', date: '2026-02-01', lab: 'Sample Path Labs' }];

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const num = (n: number | null) => (n === null ? 'null' : String(n));
/** SQL for documents and values of one person. `ns` keeps ids of different people apart (1 to 9). `uploader` is an account id: it uploaded the documents and verified the confirmed values. */
export function trendDataSql(data: { docs: SeedDoc[]; values: SeedValue[] }, o: { profile: string; uploader: string; ns: number }): string {
  const docId = (key: string) => trendId('d', o.ns * 1000 + data.docs.findIndex((d) => d.key === key) + 1);
  const sha = (key: string) => createHash('sha256').update(`trend-doc-${o.ns}-${key}`).digest('hex');
  const docsSql = data.docs.map((d) => `insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, sha256, source_sha256, mime_type, size_bytes, page_count, status)
    values ('${docId(d.key)}', '${o.profile}', '${o.uploader}', 'lab_report', '${d.date}', ${q(d.lab)}, '${sha(d.key)}', '${sha(d.key)}', 'application/pdf', 1000, 1, 'ready');`).join('\n');
  const valuesSql = data.values.map((v, i) => `insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence, origin, verification_status, verified_by, verified_at, taken_on, source_deleted)
    values ('${trendId('v', o.ns * 1000 + i + 1)}', ${v.doc === null ? 'null' : `'${docId(v.doc)}'`}, '${o.profile}', 1, 'Synthetic row', ${q(v.marker)}, ${q(v.original)}, ${q(v.unitOriginal)}, ${num(v.norm)}, ${q(v.unitNorm)}, ${v.refText === null ? 'null' : q(v.refText)}, ${num(v.low)}, ${num(v.high)}, ${v.flag === null ? 'null' : q(v.flag)}, 0.99, 'parser', '${v.status}', ${v.status === 'confirmed' ? `'${o.uploader}'` : 'null'}, ${v.status === 'confirmed' ? 'now()' : 'null'}, '${v.date}', ${v.sourceDeleted === true ? 'true' : 'false'});`).join('\n');
  return `${docsSql}\n${valuesSql}`;
}
/** The id the value of `key` has once seeded for the person with namespace `ns`, so a spec can find `trend-point-<id>`. */
export const trendValueId = (data: { values: SeedValue[] }, key: string, ns: number): string => trendId('v', ns * 1000 + data.values.findIndex((v) => v.key === key) + 1);
/** The seeded rows as `chart_values` returns them (the columns of ChartRow), for the expected points: pass them to core's buildSeries. */
export function chartRowsOf(data: { values: SeedValue[] }, o: { profile: string; ns: number }) {
  return data.values.map((v, i) => ({
    id: trendId('v', o.ns * 1000 + i + 1), profile_id: o.profile, document_id: v.doc === null ? null : `doc-${v.doc}`, page_no: 1, marker_code: v.marker,
    value_normalised: v.norm, unit_normalised: v.unitNorm, value_original: v.original, unit_original: v.unitOriginal, ref_low: v.low, ref_high: v.high, ref_range_text: v.refText,
    flag: v.flag, taken_on: v.date, verification_status: v.status, source_deleted: v.sourceDeleted === true,
  }));
}
export const NS = { main: 1, other: 2, waiting: 3, reportsOnly: 4 } as const;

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
  } else {
    throw new Error('usage: seed-s5b.ts seed-emergency-offline | seed-emergency-alone | seed-emergency-standard | seed-emergency-calm | seed-trends | seed-trends-calm | seed-emergency-two-accounts');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
