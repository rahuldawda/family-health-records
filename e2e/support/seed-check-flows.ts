// STORY-134 Maestro seeds: one made-up report of the owner with five waiting values, for the page that checks a whole report. The rows and the file are those of seed-check-all.ts (STORY-127, also used by the web spec).
// Wipes the synthetic data first, as the other seeds do. Needs SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Prints NAME=value lines (ids and a count; nothing else).
//   node e2e/support/seed-check-flows.ts seed-check-report        WHO=owner, Standard
//   node e2e/support/seed-check-flows.ts seed-check-report-calm   the owner chose the Calm look
import { pathToFileURL } from 'node:url';
import { requireEnv } from './flow.ts';
import { psqlDb, type Db } from './seed.ts';
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts)
import { ownerFamily } from './seed-slice3.ts';
import { seedCheckAll } from './seed-check-all.ts';

/** Three rows read clearly (one group in every look and text size), one in doubt (HDL and LDL are easy to mix up), and one test the app does not know. */
const ROWS = { CHOL: 'CHOLESTEROL - TOTAL', TG: 'TRIGLYCERIDES', VLDL: 'VLDL CHOLESTEROL', HDL: 'HDL CHOLESTEROL - DIRECT', OWN: 'MAGNESIUM' } as const;

export async function run(cmd: string, db: Db): Promise<void> {
  requireEnv();
  if (cmd !== 'seed-check-report' && cmd !== 'seed-check-report-calm') throw new Error('usage: seed-check-flows.ts seed-check-report | seed-check-report-calm');
  const f = await ownerFamily(db, true, 'member');
  const names = Object.values<string>(ROWS);
  const w = await seedCheckAll(db, { take: (r) => names.includes(r.name) });
  if (cmd === 'seed-check-report-calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${f.owner}'`);
  console.log(`CHECK_DOC_ID=${w.documentId}`);
  for (const [key, name] of Object.entries(ROWS)) {
    const row = w.rows.find((r) => r.name === name);
    if (!row) throw new Error(`seed-check-all.ts has no row ${name}`);
    console.log(`CHECK_${key}_ID=${row.id}`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
