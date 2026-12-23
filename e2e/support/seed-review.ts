// S5-A11 Maestro seeds for "Values to check" (STORY-014, STORY-013 AC-8). Data and helpers: seed-review-data.ts (shared with the web specs). Every command wipes the synthetic data first (as seed-slice3.ts does) and needs SUPABASE_DB_URL, STANDIN_URL,
// SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Prints NAME=value lines (ids and synthetic names the flows need; nothing else).
//   node e2e/support/seed-review.ts seed-review          owner (WHO=owner, own person "Olive Owner"), sister (member), brother (caregiver). Olive's person holds the REVIEW world: reports with real stored files, pending rows of every kind and, since O1, auto_accepted rows.
//   node e2e/support/seed-review.ts seed-review-calm     as seed-review, and the owner chose the Calm look
//   node e2e/support/seed-review.ts seed-review-viewer   STORY-114: as seed-review, and sister is a viewer
//   node e2e/support/seed-review.ts seed-review-ai       as seed-review, with only two waiting values: LDL in the newest report (A) and the AI-suggested one in B (the flow reaches it through VR-5). Prints LDL_ID, AI_ID.
//   node e2e/support/seed-review.ts seed-routing         STORY-013 AC-8: the digital report with 10 confident and 2 doubtful values, routed with the SHIPPED floors (O1). Prints LDL_ID, WAITING_COUNT, ACCEPTED_COUNT.
import { pathToFileURL } from 'node:url';
import { requireEnv } from './flow.ts';
import { IDS, psqlDb, type Db } from './seed.ts';
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts)
import { ownerFamily } from './seed-slice3.ts';
import { DOCS, ROWS, pendingOf, seedReviewData, seedRouting, type ReviewWorld } from './seed-review-data.ts';

const printWorld = (w: ReviewWorld): void => {
  for (const [k, id] of Object.entries(w.ids)) console.log(`${k}_ID=${id}`);
  for (const [k, d] of Object.entries(w.docs)) console.log(`DOC_${k}_ID=${d.id}`);
  console.log(`PENDING_COUNT=${pendingOf(w.rows).length}`);
  console.log(`PENDING_A=${pendingOf(w.rows).filter((r) => r.doc === 'A').length}`);
  console.log('OWNER_NAME=Olive Owner');
  // the words the screens say, from the seed rows (nothing typed in a flow): "<n> values to check in <r> reports" and each report's "<checked> of <total> checked"
  const reports = DOCS.map((d) => { const mine = w.rows.filter((r) => r.doc === d.key); const waiting = mine.filter((r) => r.status === 'pending').length; const checked = mine.filter((r) => r.status === 'confirmed').length; return { key: d.key, waiting, checked, total: waiting + checked }; }).filter((r) => r.waiting > 0);
  console.log(`SIZE_LINE=${pendingOf(w.rows).length} values to check in ${reports.length} reports`);
  for (const r of reports) console.log(`${r.key}_CHECKED_LINE=${r.checked} of ${r.total} checked`);
  console.log(`PENDING_LEFT_AFTER_ONE=${pendingOf(w.rows).length - 1}`);
  const checked = reports.reduce((n, r) => n + r.checked, 0);
  console.log(`PROGRESS_LINE=${checked} checked, ${pendingOf(w.rows).length} left`);
  console.log(`PROGRESS_LINE_AFTER_ONE=${checked + 1} checked, ${pendingOf(w.rows).length - 1} left`);
  console.log(`START_WORDS=${checked > 0 ? 'Carry on checking' : 'Start checking'}`);
};
export async function run(cmd: string, db: Db): Promise<void> {
  requireEnv();
  if (cmd === 'seed-review' || cmd === 'seed-review-calm') {
    const f = await ownerFamily(db, true, 'member');
    const w = await seedReviewData(db, { identity: 'owner', verifier: f.owner, profile: IDS.ownerProfile });
    if (cmd === 'seed-review-calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${f.owner}'`);
    printWorld(w);
  } else if (cmd === 'seed-review-viewer') {
    // STORY-114 AC-8: as seed-review, and sister may only look
    const f = await ownerFamily(db, true, 'member');
    const w = await seedReviewData(db, { identity: 'owner', verifier: f.owner, profile: IDS.ownerProfile });
    await db.exec(`update public.memberships set role = 'viewer' where account_id = '${f.sister}'`);
    printWorld(w);
  } else if (cmd === 'seed-review-ai') {
    const f = await ownerFamily(db, true, 'member');
    const keep = ROWS.filter((r) => ['LDL', 'AI'].includes(r.key));
    printWorld(await seedReviewData(db, { identity: 'owner', verifier: f.owner, profile: IDS.ownerProfile, rows: keep }));
  } else if (cmd === 'seed-routing') {
    const f = await ownerFamily(db, true, 'member');
    const r = await seedRouting(db, { identity: 'owner', profile: IDS.ownerProfile });
    console.log(`LDL_ID=${r.ids.LDL_C}`); console.log(`WAITING_COUNT=${r.waiting}`); console.log(`ACCEPTED_COUNT=${r.accepted}`); console.log(`DOC_ID=${r.docId}`); console.log(`OWNER_ID=${f.owner}`);
  } else {
    throw new Error('usage: seed-review.ts seed-review | seed-review-calm | seed-review-viewer | seed-review-ai | seed-routing');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
