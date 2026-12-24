// Android flows of design section 154: the database refuses every change of a value, so a save on "Check this value" fails with an error; off again. Needs SUPABASE_DB_URL. Synthetic data only.
//   node e2e/support/review-fault.ts on | off
import { psqlDb } from './seed.ts';

const url = process.env.SUPABASE_DB_URL;
const cmd = process.argv[2];
if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
if (cmd !== 'on' && cmd !== 'off') { console.error('usage: review-fault.ts on | off'); process.exit(2); }
const off = 'drop trigger if exists qa_review_fault on public.lab_values; drop function if exists public.qa_review_fault();';
const on = `create or replace function public.qa_review_fault() returns trigger language plpgsql as $f$ begin raise exception 'qa_review_fault'; end $f$;
  create trigger qa_review_fault before update on public.lab_values for each row execute function public.qa_review_fault();`;
psqlDb(url).exec(cmd === 'on' ? `${off} ${on}` : off).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
