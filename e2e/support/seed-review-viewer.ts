// Maestro seed for the viewer flows of STORY-015 and STORY-114: the review world of seed-review-data.ts, and sister may only look. Wipes the synthetic data first. Needs the same environment as
// the other review seed. Prints HDL_ID (the value the flows open).
//   node e2e/support/seed-review-viewer.ts
import { requireEnv } from './flow.ts';
import { IDS, psqlDb } from './seed.ts';
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts)
import { ownerFamily } from './seed-slice3.ts';
import { seedReviewData } from './seed-review-data.ts';

requireEnv();
const url = process.env.SUPABASE_DB_URL;
if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
const db = psqlDb(url);
const f = await ownerFamily(db, true, 'member');
const w = await seedReviewData(db, { identity: 'owner', verifier: f.owner, profile: IDS.ownerProfile });
await db.exec(`update public.memberships set role = 'viewer' where account_id = '${f.sister}'`);
console.log(`HDL_ID=${w.ids.HDL}`);
console.log(`DOC_A_ID=${w.docs.A.id}`);
