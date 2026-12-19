// Creates the first family of a new installation (STORY-086 AC8): one group, one profile with no login, and one single-use,
// 7-day OWNER invite that claims that profile. Only the SHA-256 of the token is stored. Nobody is the owner until the founder opens
// the printed link and joins like everyone else (preview, consent, Google, claim, hook, redeem), so the founder also consents.
//
//   SUPABASE_DB_URL=<admin connection> WEB_ORIGIN=<web app origin> [SUPABASE_DB_CA_FILE=<ca.pem>] node backend/supabase/scripts/bootstrap-owner.ts \
//     --family-name <name> --display-name <name>
//
// Prints exactly one line on stdout, the invite link. That link IS the ownership of the family: treat it like a password
// (see the warning in backend/supabase/README.md). Never prints the database URL, on success or on failure. A second run makes a
// separate family.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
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

const dbUrl: string = process.env.SUPABASE_DB_URL ?? die('SUPABASE_DB_URL is not set', 2);

// A database on this machine may be reached without TLS. Any other host must be reached over verified TLS, or the admin password and the
// ownership link would cross the network in the clear or to an impostor: sslmode=verify-full in the URL, or SUPABASE_DB_CA_FILE naming the
// CA certificate to check the server against. The URL is parsed here and its sslmode is never handed to the driver, which would override ours.
let target: URL;
try {
  target = new URL(dbUrl);
  if (target.protocol !== 'postgres:' && target.protocol !== 'postgresql:') throw new Error('scheme');
} catch {
  die('SUPABASE_DB_URL is not a postgres URL', 2);
  throw new Error('unreachable');
}
const host = target.hostname.replace(/^\[|\]$/g, '');
const isLocal = host === 'localhost' || host === '::1' || /^127\./.test(host);
const caFile = process.env.SUPABASE_DB_CA_FILE;
const verifiedByUrl = target.searchParams.get('sslmode') === 'verify-full';
if (!isLocal && !caFile && !verifiedByUrl) {
  die('refusing a non-local database without verified TLS: use sslmode=verify-full in SUPABASE_DB_URL or set SUPABASE_DB_CA_FILE', 2);
}
let ssl: { rejectUnauthorized: true; ca?: string } | undefined;
if (!isLocal) {
  try {
    ssl = caFile ? { rejectUnauthorized: true, ca: readFileSync(caFile, 'utf8') } : { rejectUnauthorized: true };
  } catch {
    die('SUPABASE_DB_CA_FILE could not be read', 2);
  }
}

// WEB_ORIGIN is part of the link that carries ownership: no silent default for a real database, and https only there.
let origin: string;
try {
  const raw = process.env.WEB_ORIGIN;
  if (!raw && !isLocal) throw new Error('missing');
  const u = new URL(raw ?? 'http://127.0.0.1:4173');
  if (u.protocol !== 'https:' && !(isLocal && u.protocol === 'http:')) throw new Error('scheme');
  origin = u.origin;
} catch {
  die(isLocal ? 'WEB_ORIGIN is not a valid http(s) origin' : 'WEB_ORIGIN must be set to the https origin of the web app for a non-local database', 2);
  throw new Error('unreachable');
}

const token = randomBytes(32).toString('base64url'); // 256 bits, 43 characters
const tokenHash = createHash('sha256').update(token, 'utf8').digest();

const client = new pg.Client({
  host: target.hostname.replace(/^\[|\]$/g, ''),
  port: target.port ? Number(target.port) : 5432,
  user: decodeURIComponent(target.username),
  password: decodeURIComponent(target.password),
  database: decodeURIComponent(target.pathname.replace(/^\//, '')) || undefined,
  ssl,
});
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
