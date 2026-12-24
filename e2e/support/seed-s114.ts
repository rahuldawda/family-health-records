// STORY-114 Maestro steps for AC-7, 9, 10 and 11, run after `seed-review.ts seed-review` on its synthetic world. Needs SUPABASE_DB_URL. Each step reads back what it changed. Prints no value and no text.
//   node e2e/support/seed-s114.ts change-elsewhere <value_id>   AC-7: someone else changes the value while the sheet is open (48 becomes 55, one version on)
//   node e2e/support/seed-s114.ts fault-on | fault-off          AC-9: the database refuses every history entry, so a save fails with an error; off again
//   node e2e/support/seed-s114.ts lose-picture <document_id>    AC-10: the report's stored file is not found any more
//   node e2e/support/seed-s114.ts trash-report <document_id>    AC-11: the report goes to Trash with no caller (the database marks its charted values "Source deleted")
//   node e2e/support/seed-s114.ts check <value_id> <before>:<after> <stored> <source_deleted>   exactly one history entry, from <before> to <after>; the stored value, confirmed; the mark
import { psqlDb, type Db } from './seed.ts';

const uuid = (s: string | undefined): string => {
  if (!s || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)) throw new Error('a uuid is needed');
  return s;
};
const one = async (db: Db, sql: string): Promise<string> => (await db.rows(sql))[0]?.join('|') ?? '';
const must = (ok: boolean, what: string): void => { if (!ok) throw new Error(what); };

async function run(db: Db, [cmd, a, b, c, d]: string[]): Promise<void> {
  if (cmd === 'change-elsewhere') {
    const id = uuid(a);
    const before = Number(await one(db, `select version from public.lab_values where id = '${id}'`));
    await db.exec(`update public.lab_values set value_original = '55', value_normalised = 55, verification_status = 'confirmed', version = version + 1 where id = '${id}'`);
    must((await one(db, `select value_original, version from public.lab_values where id = '${id}'`)) === `55|${before + 1}`, 'the value was not changed as meant');
  } else if (cmd === 'fault-on') {
    await db.exec(`create or replace function public.qa_s114_fault() returns trigger language plpgsql as $f$ begin raise exception 'qa_s114_fault'; end $f$;
      drop trigger if exists qa_s114_fault on public.change_history;
      create trigger qa_s114_fault before insert on public.change_history for each row execute function public.qa_s114_fault();`);
  } else if (cmd === 'fault-off') {
    await db.exec('drop trigger if exists qa_s114_fault on public.change_history; drop function if exists public.qa_s114_fault();');
  } else if (cmd === 'lose-picture') {
    const id = uuid(a);
    const before = await one(db, `select object_key from public.documents where id = '${id}'`);
    await db.exec(`update public.documents set object_key = gen_random_uuid() where id = '${id}'`);
    must((await one(db, `select object_key from public.documents where id = '${id}'`)) !== before, 'the stored file key did not change');
  } else if (cmd === 'trash-report') {
    const id = uuid(a);
    await db.exec(`update public.documents set deleted_at = now() where id = '${id}'`);
    must((await one(db, `select bool_and(source_deleted)::text from public.lab_values where document_id = '${id}' and verification_status in ('confirmed', 'auto_accepted')`)) === 'true', 'the values are not marked source deleted');
  } else if (cmd === 'check') {
    const id = uuid(a);
    const history = await one(db, `select coalesce(string_agg((before->>'value_original') || ':' || (after->>'value_original'), ',' order by at, id), '') from public.change_history where lab_value_id = '${id}' and reason_code is not null`);
    must(history === b, 'the history is not exactly the one expected change');
    must((await one(db, `select value_original, verification_status, source_deleted::text from public.lab_values where id = '${id}'`)) === `${c}|confirmed|${d}`, 'the stored value, status or mark is not the expected one');
    console.log('seed-s114 check: ok');
  } else {
    throw new Error('usage: seed-s114.ts change-elsewhere|fault-on|fault-off|lose-picture|trash-report|check');
  }
}

const url = process.env.SUPABASE_DB_URL;
if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
run(psqlDb(url), process.argv.slice(2)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
