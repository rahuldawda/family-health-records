// Harness seeds and one server check for the Maestro flows that no CI job ran before (qa-lead, 23 Dec 2026): STORY-068 leave, STORY-090 disclaimer, STORY-101 withdraw. STORY-072 uses
// `seed-slice3.ts seed-unchosen-look`, STORY-073 `seed-slice3.ts seed-calm-family` and STORY-090 `seed-disclaimer.ts`. Synthetic people only (example.test). Same environment as seed-slice3.ts.
//   node e2e/support/seed-unrun-flows.ts seed-leave-family     owner, sister (member), brother (caregiver), a managed adult "Nani Leave"; two reports on sister's own page (one uploaded by brother) and
//                                                              one she added for Nani: the leave page says "2 reports" go and 1 stays. Stand-in identity sister.
//   node e2e/support/seed-unrun-flows.ts seed-family-managed   owner, sister, brother, and the managed adult "Nani Withdraw" added by brother with a live agreement. Stand-in identity owner.
//   node e2e/support/seed-unrun-flows.ts db-now                prints the database clock (ISO), to take before a flow
//   node e2e/support/seed-unrun-flows.ts check-ack <since>     STORY-090 AC2: sister's disclaimer acknowledgement is on the server, with the server's time later than <since>. Waits up to 90 s (the offline queue).
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { managedAdultSql, ownerFamily, S3 } from './seed-slice3.ts';
import { IDS, psqlDb, type Db } from './seed.ts';
import { IDENTITIES } from './standin-oidc.ts';

export const NANI = '00000000-0000-0000-0000-0000000000c5';

/** The managed-adult agreement exactly as seed-slice3.ts writes it, for a person with another id and name. */
const namedAdultSql = (creator: string, name: string) => managedAdultSql(creator).replaceAll(S3.rajRao, NANI).replace('Raj Rao', name);

const reportSql = (profile: string, uploader: string, n: number) =>
  `insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values ('${profile}', '${uploader}', repeat('${n}', 64), repeat('${n + 1}', 64), 'application/pdf', 100, 'ready');`;

export async function run(cmd: string, db: Db, arg = '', waitMs = 90_000): Promise<string> {
  if (cmd === 'seed-leave-family') {
    const f = await ownerFamily(db);
    await db.exec(namedAdultSql(f.brother, 'Nani Leave'));
    const own = (await db.rows(`select own_profile_id from public.memberships where account_id = '${f.sister}' and group_id = '${IDS.group}'`))[0]?.[0];
    if (!own) throw new Error('sister has no own profile');
    await db.exec(reportSql(own, f.sister, 1) + reportSql(own, f.brother, 3) + reportSql(NANI, f.sister, 5));
  } else if (cmd === 'seed-family-managed') {
    const f = await ownerFamily(db);
    await db.exec(namedAdultSql(f.brother, 'Nani Withdraw'));
  } else if (cmd === 'db-now') {
    return (await db.rows('select to_char(now() at time zone \'utc\', \'YYYY-MM-DD"T"HH24:MI:SS.US"Z"\')'))[0]![0]!;
  } else if (cmd === 'check-ack') {
    if (Number.isNaN(Date.parse(arg))) throw new Error('check-ack needs the ISO time printed by db-now');
    const sql = `select count(*) from public.consent_records c join auth.users u on u.id = c.account_id
      where u.email = '${IDENTITIES.sister!.email}' and c.kind = 'disclaimer' and c.granted_at > '${new Date(arg).toISOString()}'`;
    for (const end = Date.now() + waitMs; ;) {
      if (Number((await db.rows(sql))[0]![0]) > 0) return 'acknowledgement on the server';
      if (Date.now() >= end) throw new Error('no disclaimer acknowledgement for sister on the server since the flow started');
      await sleep(Math.min(3000, waitMs));
    }
  } else {
    throw new Error('usage: seed-unrun-flows.ts seed-leave-family | seed-family-managed | db-now | check-ack <since>');
  }
  return '';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url), process.argv[3])
    .then((out) => { if (out) console.log(out); })
    .catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
