// S5-A9 seeds and words (qa-lead; STORY-009, STORY-010): the family for the Maestro flows of "Duplicates before saving". Wipes the synthetic data first, as seed-s5a.ts does, and needs the same environment
// (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Only invented people. Values are printed as NAME=value lines (nothing else is printed); words as `export NAME='value'` lines for a shell.
// The first copy of a file is saved THROUGH THE APP (so the stored hashes are the app's own); this file only reads what the app stored. A hash is never printed.
//   node e2e/support/seed-duplicates.ts seed-duplicates [calm]   the owner (WHO) and "Fixture Parent" (PARENT), a managed adult with a live agreement; with `calm` the owner's look is Calm. Prints WHO, PARENT, OWNER_PROFILE.
//   node e2e/support/seed-duplicates.ts duplicates-env           the words (from the English catalogue): SKIP, SAVE_ANYWAY, REASON, SKIPPED, FAILED, SAVING, CHECKING, PARENT_NAME. No database.
//   node e2e/support/seed-duplicates.ts duplicates-sentence <profile-id>   after the first save: SAME_RE, the sentence the second upload must show, as a whole-text regular expression, with the date of the saved report.
//   node e2e/support/seed-duplicates.ts duplicates-trash <profile-id>      moves that person's documents to the Trash as of five days ago, 10:00 UTC, and prints TRASH_RE (deleted permanently on the day 30 days after that).
//   node e2e/support/seed-duplicates.ts duplicates-counts <profile-id>     prints DOCS (all documents of the person), UPLOADING (unfinished ones) and ACTIVITY (activity entries): the numbers a flow compares before and after Skip.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { requireEnv } from './flow.ts';
import { IDS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { TEXT, ownerIdentitySql, publishManagedTextsSql } from './seed-slice3.ts';
import { trashDays } from './trash-days.ts';

const PARENT_ID = '00000000-0000-0000-0000-0000000000e1';
const PARENT_NAME = 'Fixture Parent';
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
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM-DD' as the app writes a date in English: "14 Mar 2026" */
export const dMonY = (iso: string): string => { const [y, m, d] = iso.split('-'); return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`; };
const uuid = (s: string): string => { if (!/^[0-9a-f-]{36}$/.test(s)) throw new Error('a profile id is expected'); return s; };

export function duplicatesEnv(): Record<string, string> {
  return {
    SKIP: rx(word('upload.repeat.skip')), SAVE_ANYWAY: rx(word('upload.repeat.saveAnyway')), REASON: rx(word('upload.repeat.reason')), SKIPPED: rx(word('upload.repeat.skipped')),
    FAILED: rx(word('upload.repeat.failed')), SAVING: rx(word('upload.saving')), CHECKING: rx(word('upload.repeat.checking')), PARENT_NAME: PARENT_NAME,
  };
}

export async function run(cmd: string, arg: string | undefined, db: Db): Promise<void> {
  if (cmd === 'seed-duplicates' || cmd === 'seed-duplicates-calm') {
    requireEnv();
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    await db.exec(publishManagedTextsSql());
    await db.exec(ownerIdentitySql());
    await db.exec(`
      insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
      values ('${PARENT_ID}', '${IDS.group}', null, '${PARENT_NAME}', '1952-05-08', '${IDS.owner}', 'parent', null, null);
      insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
      values ('${IDS.owner}', '${PARENT_ID}', 'managed_adult', 'caregiver_on_behalf', '${TEXT.managed}', 'oral', now());`);
    if (cmd === 'seed-duplicates-calm' || arg === 'calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${IDS.owner}'`);
    console.log('WHO=owner'); console.log(`PARENT=${PARENT_ID}`); console.log(`OWNER_PROFILE=${IDS.ownerProfile}`);
  } else if (cmd === 'duplicates-env') {
    for (const [k, v] of Object.entries(duplicatesEnv())) console.log(`export ${k}=${sh(v)}`);
  } else if (cmd === 'duplicates-sentence') {
    const p = uuid(arg ?? '');
    const r = await db.rows(`select coalesce(doc_date::text, '') from public.documents where profile_id = '${p}' and status = 'ready' order by created_at limit 1`);
    const date = r[0]?.[0];
    if (!date) throw new Error('no saved document for that person: save the first copy first');
    console.log(`export SAME_RE=${sh(rx(word('upload.repeat.same', { name: PARENT_NAME, date: dMonY(date) })))}`); console.log(`export DOC_DATE=${sh(date)}`);
  } else if (cmd === 'duplicates-trash') {
    const p = uuid(arg ?? '');
    const days = trashDays();
    await db.exec(`update public.documents set deleted_at = '${days.moved}T10:00:00+00', deleted_by = '${IDS.owner}' where profile_id = '${p}'`);
    console.log(`export TRASH_RE=${sh(rx(word('upload.repeat.trash', { name: PARENT_NAME, date: dMonY(days.gone) })))}`);
  } else if (cmd === 'duplicates-counts') {
    const p = uuid(arg ?? '');
    const d = await db.rows(`select count(*), count(*) filter (where status = 'uploading') from public.documents where profile_id = '${p}'`);
    const a = await db.rows('select count(*) from public.activity_log');
    console.log(`DOCS=${d[0]![0]}`); console.log(`UPLOADING=${d[0]![1]}`); console.log(`ACTIVITY=${a[0]![0]}`);
  } else {
    throw new Error('usage: seed-duplicates.ts seed-duplicates [calm] | duplicates-env | duplicates-sentence <profile> | duplicates-trash <profile> | duplicates-counts <profile>');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'duplicates-env') { for (const [k, v] of Object.entries(duplicatesEnv())) console.log(`export ${k}=${sh(v)}`); process.exit(0); } // words only: no database
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', process.argv[3], psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
