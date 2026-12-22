// Harness seed for the STORY-058 "Whose reports?" Maestro flow (qa-lead, S5-B4, 21 Dec 2026). NEW file: seed-slice3.ts is protected and is used, not edited.
//   node e2e/support/seed-person-choice.ts seed-family-people
//     = seed-slice3.ts `seed-owner-family` (owner "Olive Owner", sister "Sita Sister" as member, brother "Bhanu Brother" as caregiver, the child "Kiran Kid" waiting for the owner)
//       plus one managed adult "Xavier Xtra" with a live managed-adult agreement, added by brother. The flow signs in as brother (stand-in identity `brother`).
// Wipes the synthetic data first, like every seed. Needs the same environment as seed-slice3.ts (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Synthetic people only.
// Not wired into CI by this file: scripts/ci/run-maestro.sh (devops-release) calls `node e2e/support/seed-person-choice.ts seed-family-people` before e2e/mobile/STORY-058-whose-reports.yaml.
import { pathToFileURL } from 'node:url';
import { run } from './seed-slice3.ts';
import { IDS, psqlDb } from './seed.ts';
import { IDENTITIES } from './standin-oidc.ts';

export const XAVIER = '00000000-0000-0000-0000-0000000000c7' as const;

export async function seedFamilyPeople(): Promise<void> {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error('SUPABASE_DB_URL is not set');
  const db = psqlDb(url);
  await run('seed-owner-family', db);
  const brother = (await db.rows(`select id from auth.users where email = '${IDENTITIES.brother!.email}'`))[0]?.[0];
  if (!brother) throw new Error('seed-owner-family did not create brother');
  await db.exec(`
    insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
    values ('${XAVIER}', '${IDS.group}', null, 'Xavier Xtra', '1950-03-12', '${brother}', 'parent', null, null);
    insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
    values ('${brother}', '${XAVIER}', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', now());`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== 'seed-family-people') { console.error('usage: seed-person-choice.ts seed-family-people'); process.exit(2); }
  seedFamilyPeople().catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
