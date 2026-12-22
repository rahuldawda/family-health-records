// Harness for the slice 2 Maestro flows (SLICE2_ACCEPTANCE.md section 7). Maestro cannot reach a database, so run-maestro.sh calls this.
//   node scripts/ci/maestro-seed.ts seed            wipes the synthetic data, seeds an owner, a family and two invites, and prints
//                                                   INVITE_LINK=<link> and USED_INVITE_LINK=<link> (one per line, nothing else on stdout)
//   node scripts/ci/maestro-seed.ts seed-joined     wipes, seeds the family and makes member "sister" join through the real flow
//   node scripts/ci/maestro-seed.ts assert-no-rows <email>   exits 1 unless the consent-before-sign-in leftovers are all zero
// Needs SUPABASE_DB_URL (the local stack, scripts/ci/export-stack-env.sh) and psql. INVITE_ORIGIN is the origin of the invite link.
import { joinThroughFlow, requireEnv } from '../../e2e/support/flow.ts';
import { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';
import { IDS, countsSql, psqlDb, randomToken, resetSql, seedFamilySql, seedInviteSql } from '../../e2e/support/seed.ts';
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts); the functions int tests do not set this

const url = process.env.SUPABASE_DB_URL;
if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
const db = psqlDb(url);
const [cmd, arg] = process.argv.slice(2);

if (cmd === 'seed') {
  const origin = (process.env.INVITE_ORIGIN ?? '').replace(/\/$/, '');
  if (!origin) { console.error('INVITE_ORIGIN is not set'); process.exit(2); }
  const valid = randomToken();
  const used = randomToken();
  await db.exec(resetSql());
  await db.exec(seedFamilySql());
  await db.exec(seedInviteSql({ token: valid, role: 'member' }));
  await db.exec(seedInviteSql({ token: used, role: 'member', used: true }));
  console.log(`INVITE_LINK=${origin}/join#t=${valid}`);
  console.log(`USED_INVITE_LINK=${origin}/join#t=${used}`);
} else if (cmd === 'seed-joined') {
  // Wipes, seeds the family, then member "sister" joins through the real flow (prepare-invite, Auth sign-in with the stand-in,
  // redeem-invite with consent), so she is a joined member with consent records. Prints nothing. Also needs STANDIN_URL, SUPABASE_URL
  // and SUPABASE_PUBLISHABLE_KEY.
  requireEnv();
  await db.exec(resetSql());
  await db.exec(seedFamilySql());
  await joinThroughFlow(db, 'sister', 'member');
  const [row] = await db.rows(`select (select count(*) from public.memberships where role = 'member'), (select count(*) from public.consent_records where kind = 'privacy_notice' and account_id <> '${IDS.owner}');`);
  if (row?.[0] !== '1' || row?.[1] !== '1') { console.error('sister did not end up as one joined member with a consent record'); process.exit(1); }
} else if (cmd === 'assert-no-rows' && arg) {
  const [row] = await db.rows(countsSql(arg));
  // The seven counters are auth users, accounts, profiles, memberships, claims, consent records and used invites. The first six must
  // be zero; the used-invite counter is not part of the contract (the harness seeds one used invite). Only counts are printed.
  const names = ['auth users', 'accounts', 'profiles', 'memberships', 'claims', 'consent records'];
  const bad = names.map((n, i) => [n, Number(row?.[i])] as const).filter(([, v]) => v !== 0);
  if (bad.length > 0) { console.error(`rows exist that must not: ${bad.map(([n, v]) => `${n}=${v}`).join(', ')}`); process.exit(1); }
  console.log('no auth user, account, profile, membership, claim or consent row for the declined invite');
} else if (cmd === 'assert-joined' && arg) {
  // The state the protected 091 flow ends in (decline steps, then Back, re-tick, agree, join): exactly one auth user, account, profile
  // and membership for this email, and two consent records, one per kind, each with the version the app shows and records (CONSENT_VERSIONS from packages/core, not the e2e fixture's TEXT_VERSIONS). Counts and kinds only.
  if (!/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$/.test(arg)) { console.error('not an email address'); process.exit(2); }
  const [row] = await db.rows(`select
    (select count(*) from auth.users where email = '${arg}'),
    (select count(*) from public.accounts a join auth.users u on u.id = a.id where u.email = '${arg}'),
    (select count(*) from public.profiles p join auth.users u on u.id = p.account_id where u.email = '${arg}'),
    (select count(*) from public.memberships m join auth.users u on u.id = m.account_id where u.email = '${arg}'),
    (select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${arg}' and c.kind <> 'disclaimer'),
    (select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${arg}'
       and ((c.kind = 'privacy_notice' and c.text_version = '${CONSENT_VERSIONS.privacy_notice}') or (c.kind = 'family_visibility' and c.text_version = '${CONSENT_VERSIONS.family_visibility}')));`);
  const names = ['auth users', 'accounts', 'profiles', 'memberships', 'consent records', 'consent records of the right kind and text version'];
  const want = [1, 1, 1, 1, 2, 2];
  const bad = names.map((n, i) => [n, Number(row?.[i]), want[i]] as const).filter(([, v, w]) => v !== w);
  if (bad.length > 0) { console.error(`unexpected state: ${bad.map(([n, v, w]) => `${n}=${v} (want ${w})`).join(', ')}`); process.exit(1); }
  console.log('one auth user, account, profile and membership and both consent records (privacy_notice, family_visibility) with the versions in CONSENT_VERSIONS');
} else {
  console.error('usage: maestro-seed.ts seed | seed-joined | assert-no-rows <email> | assert-joined <email>');
  process.exit(2);
}
