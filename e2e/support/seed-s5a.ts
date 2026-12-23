// Track A seeds (slice 5). S5-A7 (STORY-001, 006, 007: add a report on Android): `seed-upload-roles`. Wipes the synthetic data first, as seed-slice3.ts does, and needs the same environment
// (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Only invented people. The values the flows and scripts need are printed as NAME=value lines (nothing else is printed).
//   node e2e/support/seed-s5a.ts seed-upload-roles   the owner (WHO) and brother joined as a viewer (VIEWER); the owner's own profile is PERSON_ID and OWNER_PROFILE (the person the report is for).
//   node e2e/support/seed-s5a.ts seed-suggest-people [calm]   S5-A8 (STORY-008, 011): the owner (WHO) and three people the owner may add for: PATIENT_A "Test Patient A" (the name the fixtures print), PATIENT_B and RAVI "Ravi Fixture"
//                                                     (a name no fixture prints); with `calm` the owner's look is Calm. Prints WHO, PATIENT_A, PATIENT_B, RAVI, OWNER_PROFILE.
//   node e2e/support/seed-s5a.ts suggest-env          S5-A8: prints `export NAME='value'` lines for the Maestro flows: the words (from the English catalogue) and the values (from the fixtures' expected.json); no wording or value is typed in a flow.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { joinThroughFlow, requireEnv } from './flow.ts';
import { IDS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { TEXT, ownerIdentitySql, publishManagedTextsSql } from './seed-slice3.ts';

const SUGGEST = {
  patientA: '00000000-0000-0000-0000-0000000000d1', patientB: '00000000-0000-0000-0000-0000000000d2', ravi: '00000000-0000-0000-0000-0000000000d3',
} as const;
/** A managed adult with a live agreement, added by the owner (as FS-6 does): a person a report may be added for. */
const managedPersonSql = (id: string, name: string) => `
  insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
  values ('${id}', '${IDS.group}', null, '${name}', '1980-03-12', '${IDS.owner}', 'parent', null, null);
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values ('${IDS.owner}', '${id}', 'managed_adult', 'caregiver_on_behalf', '${TEXT.managed}', 'oral', now());`;

const ROOT = resolve(import.meta.dirname, '../..');
const catalogue = (): Record<string, unknown> => Object.assign({}, ...readdirSync(join(ROOT, 'packages/i18n/locales/en')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ROOT, 'packages/i18n/locales/en', f), 'utf8')) as object));
function word(key: string, vars: Record<string, string> = {}): string {
  const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), catalogue());
  if (typeof v !== 'string') throw new Error(`the English catalogue has no string for ${key}`);
  return v.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? '');
}
/** a Maestro text selector is a regular expression that must match the whole text: escape what a regular expression reads */
const rx = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sh = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;
function expected(short: string) {
  const dir = readdirSync(join(ROOT, 'fixtures/reports')).find((n) => n.startsWith(`${short}-`));
  if (!dir) throw new Error(`no fixture ${short}`);
  return JSON.parse(readFileSync(join(ROOT, 'fixtures/reports', dir, 'expected.json'), 'utf8')) as { document: { type: string; date: string; lab_name: string; doctor: string } };
}
/** The environment of the Maestro flows of S5-A8: words from the catalogue (regex-escaped where a flow matches text), values from fx01. */
function suggestEnv(): Record<string, string> {
  const e = expected('fx01').document; const [y, m, d] = e.date.split('-');
  return {
    SUGGESTED: rx(word('upload.suggested')), HELP: rx(word('upload.suggestedHelp')), LAB_WORD: rx(word(`upload.type.${e.type}`)), BILL_WORD: rx(word('upload.type.bill')), OTHER_WORD: rx(word('upload.type.other')), CHOOSE_WORD: rx(word('upload.type.choose')),
    QUESTION: rx(word('upload.type.question')), TYPE_REASON: rx(word('upload.type.reason')), DATE_REASON: rx(word('upload.date.reason')), NAME_ANSWER: rx(word('upload.nameAnswer')),
    NOT_A_DATE: rx(word('family.dob.notADate')), DATE_NOT_FOUND: rx(word('upload.date.notFound')), CALM_DATE_RE: `${rx(word('upload.date.calmLine', { date: '' }).trim())} .*${y}`,
    LINE_A: rx(word('upload.personLine', { name: 'Test Patient A' })), LINE_RAVI: rx(word('upload.personLine', { name: 'Ravi Fixture' })), KEPT: rx(word('upload.nameKept', { chosen: 'Ravi Fixture' })),
    BANNER_RE: rx(word('upload.nameMismatch', { named: 'Test Patient A', chosen: 'Ravi Fixture' })), KEEP_BUTTON: rx(word('upload.nameKeep', { chosen: 'Ravi Fixture' })),
    DATE_TEXT: `${Number(d)} ${Number(m)} ${y}`, DATE_ISO: e.date, EXP_LAB: rx(e.lab_name), EXP_DOCTOR: rx(e.doctor), EXP_LAB_RAW: e.lab_name, EXP_DOCTOR_RAW: e.doctor, EXP_TYPE: e.type,
    EDITED_LAB: 'Edited Lab Name', EDITED_DOCTOR: 'Dr Edited Name', EDITED_DATE: `15 ${Number(m)} ${y}`, EDITED_DATE_ISO: `${y}-${m}-15`,
  };
}

export async function run(cmd: string, db: Db): Promise<void> {
  if (cmd === 'seed-upload-roles') {
    requireEnv();
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    await db.exec(publishManagedTextsSql());
    await db.exec(ownerIdentitySql());
    await joinThroughFlow(db, 'brother', 'viewer');
    console.log('WHO=owner');
    console.log('VIEWER=brother');
    console.log(`PERSON_ID=${IDS.ownerProfile}`);
    console.log(`OWNER_PROFILE=${IDS.ownerProfile}`);
  } else if (cmd === 'seed-suggest-people' || cmd === 'seed-suggest-people-calm') {
    requireEnv();
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    await db.exec(publishManagedTextsSql());
    await db.exec(ownerIdentitySql());
    await db.exec(managedPersonSql(SUGGEST.patientA, 'Test Patient A') + managedPersonSql(SUGGEST.patientB, 'Test Patient B') + managedPersonSql(SUGGEST.ravi, 'Ravi Fixture'));
    if (cmd === 'seed-suggest-people-calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${IDS.owner}'`);
    console.log('WHO=owner');
    console.log(`PATIENT_A=${SUGGEST.patientA}`); console.log(`PATIENT_B=${SUGGEST.patientB}`); console.log(`RAVI=${SUGGEST.ravi}`);
    console.log(`OWNER_PROFILE=${IDS.ownerProfile}`);
  } else if (cmd === 'suggest-env') {
    for (const [k, v] of Object.entries(suggestEnv())) console.log(`export ${k}=${sh(v)}`);
  } else {
    throw new Error('usage: seed-s5a.ts seed-upload-roles | seed-suggest-people | seed-suggest-people-calm | suggest-env');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (process.argv[2] === 'suggest-env') { for (const [k, v] of Object.entries(suggestEnv())) console.log(`export ${k}=${sh(v)}`); process.exit(0); } // words and fixture values only: no database
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
