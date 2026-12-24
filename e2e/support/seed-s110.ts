// STORY-110 (qa-lead): people who agreed to an earlier privacy text, for the Android flows e2e/mobile/STORY-110-*.yaml. Wipes the synthetic data first, as
// seed-slice3.ts does, and needs the same environment. Only invented people. Each command prints NAME=value lines that the flows need (nothing else).
//   node e2e/support/seed-s110.ts seed-agree-again         the owner and sister (member), both agreed to the older texts; WHO=sister.
//   node e2e/support/seed-s110.ts seed-agree-again-owner   the same, the owner in Calm; WHO=owner, NEW_OWNER is the only other member's name.
//   node e2e/support/seed-s110.ts seed-agree-again-held    the owner alone, who looks after one managed adult; WHO=owner, MANAGED_ID.
import { pathToFileURL } from 'node:url';
import { joinThroughFlow, requireEnv } from './flow.ts';
import { IDS, OLDER_TEXT_VERSIONS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { S3, managedAdultSql, ownerIdentitySql, publishManagedTextsSql } from './seed-slice3.ts';
import { IDENTITIES } from './standin-oidc.ts';

const agedSql = (accountId: string) => `
  update public.consent_records set text_version = case kind when 'privacy_notice' then '${OLDER_TEXT_VERSIONS.privacy_notice}' else '${OLDER_TEXT_VERSIONS.family_visibility}' end
   where account_id = '${accountId}' and kind in ('privacy_notice', 'family_visibility');`;

export async function run(cmd: string, db: Db): Promise<void> {
  if (!['seed-agree-again', 'seed-agree-again-owner', 'seed-agree-again-held'].includes(cmd)) throw new Error('usage: seed-s110.ts seed-agree-again|seed-agree-again-owner|seed-agree-again-held');
  requireEnv();
  await db.exec(resetSql());
  await db.exec(seedFamilySql(OLDER_TEXT_VERSIONS));
  await db.exec(publishManagedTextsSql());
  await db.exec(ownerIdentitySql());
  if (cmd === 'seed-agree-again-held') {
    await db.exec(managedAdultSql(IDS.owner));
    console.log('WHO=owner');
    console.log(`MANAGED_ID=${S3.rajRao}`);
    return;
  }
  const sister = await joinThroughFlow(db, 'sister', 'member');
  await db.exec(agedSql(sister.userId));
  if (cmd === 'seed-agree-again-owner') {
    await db.exec(`update public.accounts set ui_mode = 'calm' where id = '${IDS.owner}';`);
    console.log('WHO=owner');
    console.log(`NEW_OWNER=${IDENTITIES.sister!.name}`);
  } else {
    console.log('WHO=sister');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
