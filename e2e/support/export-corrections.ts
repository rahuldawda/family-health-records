// STORY-087 AC10 on Android: synthetic corrections for the account the export flow signs in as (brother), and what corrections.json of that download must then hold. Test data only.
//   node e2e/support/export-corrections.ts <expected.json>
// Writes two corrections of brother's own values and one of the owner's (which must not be in brother's download), and the expected file, newest first. Run after seed-slice3.ts seed-account-rights.
import { writeFileSync } from 'node:fs';
import { IDS, psqlDb } from './seed.ts';
import { IDENTITIES } from './standin-oidc.ts';

const url = process.env.SUPABASE_DB_URL;
const out = process.argv[2];
if (!url || !out) { console.error('usage: SUPABASE_DB_URL=... node e2e/support/export-corrections.ts <expected.json>'); process.exit(2); }
const db = psqlDb(url);
const [brother] = await db.rows(`select p.id, p.full_name, a.id from auth.users a join public.profiles p on p.account_id = a.id where a.email = '${IDENTITIES.brother.email}'`);
const [owner] = await db.rows(`select full_name from public.profiles where id = '${IDS.ownerProfile}'`);
if (!brother || !owner) { console.error('export-corrections: run seed-slice3.ts seed-account-rights first'); process.exit(1); }
const [profile, name, account] = brother as [string, string, string];

const before = { marker_code: 'LDL_C', value_original: '182', unit_original: 'mg/dL', flag: 'H', verification_status: 'pending' };
const after = { marker_code: 'LDL_C', value_original: '128', unit_original: 'mg/dL', flag: null, verification_status: 'confirmed', doc_type: 'lab_report', doc_date: '2026-03-14' };
const row = (of: string, actor: string, code: string, reason: string | null, at: string) =>
  `('${of}', 'correct_reading', '${JSON.stringify(before)}', '${JSON.stringify(after)}', '${actor}', '${code}', ${reason === null ? 'null' : `'${reason}'`}, '${at}')`;
await db.exec(`insert into public.change_history (profile_id, action, before, after, actor_account_id, reason_code, reason, at) values
  ${row(profile, IDS.owner, 'typed_wrong', null, '2026-12-20T06:00:00Z')},
  ${row(profile, account, 'other', 'Made up test reason', '2026-12-21T06:00:00Z')},
  ${row(IDS.ownerProfile, IDS.owner, 'read_wrong', null, '2026-12-22T06:00:00Z')}`);

const entry = (date: string, by: string, reason: string) => ({
  date, at: `${date}T06:00:00Z`, person: name, changed_by: by, change: 'Value corrected', report: { type: 'lab_report', date: '2026-03-14' },
  before: { test: 'LDL cholesterol', value: '182', unit: 'mg/dL', marked: 'High' }, after: { test: 'LDL cholesterol', value: '128', unit: 'mg/dL', marked: null }, reason,
});
writeFileSync(out, JSON.stringify([entry('2026-12-21', name, 'Made up test reason'), entry('2026-12-20', owner[0]!, 'It was typed wrong before')]));
console.log('ok: two corrections for the exporting account and one for another person');
