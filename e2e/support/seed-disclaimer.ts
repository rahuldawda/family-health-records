// Harness seed for the STORY-090 Maestro flow (qa-lead, S5-B5, 21 Dec 2026). NEW file: seed-slice3.ts is protected and is used, not edited.
//   node e2e/support/seed-disclaimer.ts seed-disclaimer-unacknowledged
//     = seed-slice3.ts `seed-owner-family` (owner Olive Owner, sister Sita Sister as member, brother Bhanu Brother as caregiver), the current disclaimer version published, and a `disclaimer` record
//       for every account EXCEPT sister: she meets "Please read" on sign-in, the others go straight to Home. The flow signs in as sister (stand-in identity `sister`).
//   node e2e/support/seed-disclaimer.ts seed-disclaimer-acknowledged   as above, and sister has read it too (for the About flow)
// Wipes the synthetic data first. Needs the same environment as seed-slice3.ts. HARNESS NOTE: every OTHER seed must also give its accounts the current acknowledgement once the gate exists, or the existing
// flows meet the step; the PR carries an amend script for that (`acknowledgeSql` below is the row).
import { pathToFileURL } from 'node:url';
import { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';
import { run } from './seed-slice3.ts';
import { psqlDb } from './seed.ts';
import { IDENTITIES } from './standin-oidc.ts';

const version = (): string => (CONSENT_VERSIONS as Record<string, string>).disclaimer!;
export const acknowledgeSql = (userId: string) =>
  `insert into public.consent_text_versions (kind, text_version) values ('disclaimer', '${version()}') on conflict do nothing;
   insert into public.consent_records (account_id, kind, capacity, text_version, method) values ('${userId}', 'disclaimer', 'self', '${version()}', 'button');`;

export async function seedDisclaimer(everyone: boolean): Promise<void> {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error('SUPABASE_DB_URL is not set');
  const db = psqlDb(url);
  await run('seed-owner-family', db);
  const ids = (await db.rows('select id, email from auth.users')).map((r) => ({ id: r[0]!, email: r[1]! }));
  // the harness trigger (resetSql in e2e/support/seed.ts) has already given every account the current acknowledgement; sister is the one who has not read it
  if (!everyone) {
    const sister = ids.find((x) => x.email === IDENTITIES.sister!.email);
    if (!sister) throw new Error('seed-owner-family did not create sister');
    await db.exec(`delete from public.consent_records where account_id = '${sister.id}' and kind = 'disclaimer'`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cmd = process.argv[2];
  if (cmd !== 'seed-disclaimer-unacknowledged' && cmd !== 'seed-disclaimer-acknowledged') { console.error('usage: seed-disclaimer.ts seed-disclaimer-unacknowledged | seed-disclaimer-acknowledged'); process.exit(2); }
  seedDisclaimer(cmd === 'seed-disclaimer-acknowledged').catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
