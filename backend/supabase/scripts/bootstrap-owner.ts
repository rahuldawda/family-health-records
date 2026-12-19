// Creates the first family of a new installation (STORY-086 AC8): one group, one profile with no login, and one single-use,
// 7-day OWNER invite that claims that profile. Only the SHA-256 of the token is stored. Nobody is the owner until the founder opens
// the printed link and joins like everyone else (preview, consent, Google, claim, hook, redeem), so the founder also consents.
//
//   SUPABASE_DB_URL=<admin connection> WEB_ORIGIN=<web app origin> node backend/supabase/scripts/bootstrap-owner.ts \
//     --family-name <name> --display-name <name>
//
// Prints exactly one line on stdout, the invite link. That link IS the ownership of the family: treat it like a password
// (see the warning in backend/supabase/README.md). Never prints the database URL, on success or on failure. A second run makes a
// separate family.
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import pg from 'pg';

const USAGE = 'usage: SUPABASE_DB_URL=... [WEB_ORIGIN=...] node bootstrap-owner.ts --family-name <name> --display-name <name>';
const die = (message: string, code = 1): never => {
  console.error(message);
  process.exit(code);
};

let values: { 'family-name'?: string; 'display-name'?: string };
try {
  values = parseArgs({ options: { 'family-name': { type: 'string' }, 'display-name': { type: 'string' } }, strict: true, allowPositionals: false }).values;
} catch {
  die(USAGE, 2);
  throw new Error('unreachable');
}
const clean = (v: string | undefined): string | null => {
  const t = v?.trim();
  // eslint-disable-next-line no-control-regex
  return t && t.length <= 200 && !/[\u0000-\u001f\u007f]/.test(t) ? t : null;
};
const familyName = clean(values['family-name']);
const displayName = clean(values['display-name']);
if (!familyName || !displayName) die(USAGE, 2);

const dbUrl = process.env.SUPABASE_DB_URL;
if (!dbUrl) die('SUPABASE_DB_URL is not set', 2);
let origin: string;
try {
  const u = new URL(process.env.WEB_ORIGIN ?? 'http://127.0.0.1:4173');
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('scheme');
  origin = u.origin;
} catch {
  die('WEB_ORIGIN is not a valid http(s) origin', 2);
  throw new Error('unreachable');
}

const token = randomBytes(32).toString('base64url'); // 256 bits, 43 characters
const tokenHash = createHash('sha256').update(token, 'utf8').digest();

const client = new pg.Client({ connectionString: dbUrl });
try {
  await client.connect();
  await client.query('begin');
  const group = await client.query<{ id: string }>('insert into public.groups (name, created_by) values ($1, null) returning id', [familyName]);
  const groupId = group.rows[0]!.id;
  const profile = await client.query<{ id: string }>('insert into public.profiles (group_id, account_id, full_name) values ($1, null, $2) returning id', [groupId, displayName]);
  await client.query(
    `insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at)
     values ($1, $2, 'owner', $3, null, now() + interval '7 days')`,
    [groupId, tokenHash, profile.rows[0]!.id],
  );
  await client.query('commit');
} catch (e) {
  await client.query('rollback').catch(() => undefined);
  // the error text can carry connection details; print only a fixed message and, when it is a plain system code, that code
  const code = typeof (e as { code?: unknown }).code === 'string' && /^[A-Z0-9_]{3,20}$/.test((e as { code: string }).code) ? ` (${(e as { code: string }).code})` : '';
  die(`could not create the family${code}`);
} finally {
  await client.end().catch(() => undefined);
}
console.log(`${origin}/join#t=${token}`);
