// Track A seeds (slice 5). S5-A7 (STORY-001, 006, 007: add a report on Android): `seed-upload-roles`. Wipes the synthetic data first, as seed-slice3.ts does, and needs the same environment
// (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Only invented people. The values the flows and scripts need are printed as NAME=value lines (nothing else is printed).
//   node e2e/support/seed-s5a.ts seed-upload-roles   the owner (WHO) and brother joined as a viewer (VIEWER); the owner's own profile is PERSON_ID and OWNER_PROFILE (the person the report is for).
import { pathToFileURL } from 'node:url';
import { joinThroughFlow, requireEnv } from './flow.ts';
import { IDS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { ownerIdentitySql, publishManagedTextsSql } from './seed-slice3.ts';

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
  } else {
    throw new Error('usage: seed-s5a.ts seed-upload-roles');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
