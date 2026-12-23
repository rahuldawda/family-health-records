// The "replay deletions" step of a restore (STORY-098 AC8, AC9; threat model SR-70). A dump taken before an account was deleted brings that account back. Run this on the
// restored database, after pg_restore and any pending migrations and BEFORE anyone uses the app: `node ops/restore.ts` (docs/ops/RESTORE.md, Part B).
//
// The markers are the objects `tombstones/<account id>.json` in the backups bucket, written by the deletion job before it purges an account. The id is in the name, so
// only a listing is needed, never a read (the list-only key is enough). Hidden versions count: hiding a marker must not bring a person back.
// Every account named is removed with public.purge_account, the function that deleted it the first time, so there is one set of rules. All or nothing: one transaction.
//
// It stops with nothing changed when the listing cannot be read, when the bucket does not look like the backups bucket, or when any marker name is not as written.
// Output is PASS, or FAIL and a fixed word; never an id, a count, a key or a database message. Exit 0 only for PASS. Only node: built-ins, and `aws` and `psql` on PATH.
import { spawnSync } from 'node:child_process';
import { listAllVersions, type S3Config } from './s3.ts';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const MARKER = new RegExp(`^tombstones/(${UUID})\\.json$`);
const DUMP_KEY = /^db-\d{4}-\d{2}-\d{2}\.dump\.age$/;
// purge_account as of this migration removes the consent records too; an older restored schema is brought up to date first
export const NEEDED_MIGRATION = '20261222095000';

export type FailCode = 'config_missing' | 'listing_unreadable' | 'bucket_unexpected' | 'marker_malformed' | 'schema_too_old' | 'database_failed';
export type ReplayResult = { ok: true; familyWithoutOwner: boolean } | { ok: false; code: FailCode };

export interface ReplayDeps {
  /** Every key in the backups bucket, hidden versions included. Throws when it cannot be read. */
  listKeys(): Promise<string[]>;
  /** Runs a script on the restored database and returns what it prints (tuples only). Throws on any error. */
  sql(script: string): Promise<string>;
}

/** The account ids of the markers, or a code when the listing is not one to act on. */
export function deletedAccounts(keys: string[]): { ids: string[] } | { code: FailCode } {
  const markers = keys.filter((k) => k.startsWith('tombstones/'));
  // a wrong bucket would list no marker at all and look like "nobody was deleted"
  if (markers.length === 0 && !keys.some((k) => DUMP_KEY.test(k))) return { code: 'bucket_unexpected' };
  const ids = new Set<string>();
  for (const key of markers) {
    const id = MARKER.exec(key)?.[1];
    if (!id) return { code: 'marker_malformed' };
    ids.add(id);
  }
  return { ids: [...ids] };
}

// `ids` were matched against MARKER, so they hold hex digits and hyphens only
const replayScript = (ids: string[]): string => `begin;
do $replay$
declare
  v_ids uuid[] := array[${ids.map((id) => `'${id}'`).join(',')}]::uuid[];
  v_id  uuid;
begin
  foreach v_id in array v_ids loop
    if exists (select 1 from public.accounts a where a.id = v_id) then
      -- the restored database may hold the request or not: purge_account acts only on one that is 7 days old
      update public.deletion_requests set requested_at = now() - interval '8 days'
       where account_id = v_id and completed_at is null and cancelled_at is null;
      if not found then
        insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (v_id, now() - interval '8 days', now(), 'app');
      end if;
      if not public.purge_account(v_id) then raise exception 'replay_incomplete'; end if;
    else
      -- signed in but not yet joined when the dump was taken: no account to purge, only the sign-in
      delete from auth.audit_log_entries where payload->>'actor_id' = v_id::text or payload->'traits'->>'user_id' = v_id::text;
      delete from public.invite_claims c using auth.users u where u.id = v_id and c.email = lower(u.email);
      delete from auth.users where id = v_id;
    end if;
  end loop;
  if exists (select 1 from auth.users u where u.id = any (v_ids)) or exists (select 1 from public.accounts a where a.id = any (v_ids)) then
    raise exception 'replay_incomplete';
  end if;
end
$replay$;
commit;
`;

export async function replayDeletions(deps: ReplayDeps): Promise<ReplayResult> {
  let keys: string[];
  try { keys = await deps.listKeys(); } catch { return { ok: false, code: 'listing_unreadable' }; }
  const found = deletedAccounts(keys);
  if ('code' in found) return { ok: false, code: found.code };
  try {
    const current = await deps.sql(`select count(*) from supabase_migrations.schema_migrations where version = '${NEEDED_MIGRATION}';`);
    if (current.trim() !== '1') return { ok: false, code: 'schema_too_old' };
    if (found.ids.length > 0) await deps.sql(replayScript(found.ids));
    // a dump from before a change of owner can hold the old owner, now deleted: the person restoring is told
    const ownerless = await deps.sql(`select count(*) from public.groups g where exists (select 1 from public.memberships m where m.group_id = g.id)
      and not exists (select 1 from public.memberships m where m.group_id = g.id and m.role = 'owner');`);
    return { ok: true, familyWithoutOwner: ownerless.trim() !== '0' };
  } catch {
    return { ok: false, code: 'database_failed' };
  }
}

/** The connection goes to psql in its environment, so no password is on a command line. */
export function psqlEnv(url: string): Record<string, string> {
  const u = new URL(url);
  if (u.protocol !== 'postgresql:' && u.protocol !== 'postgres:') throw new Error('not_postgres');
  const sslmode = u.searchParams.get('sslmode');
  return {
    PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)) || 'postgres', ...(sslmode ? { PGSSLMODE: sslmode } : {}),
  };
}

function psql(env: Record<string, string>, script: string): string {
  const r = spawnSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], {
    env: { PATH: process.env.PATH ?? '', ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}), ...env },
    input: script, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 600_000,
  });
  if (r.status !== 0) throw new Error('psql_failed');
  return r.stdout;
}

async function main(): Promise<number> {
  const endpoint = process.env.B2_S3_ENDPOINT ?? '';
  const accessKeyId = process.env.B2_USAGE_KEY_ID ?? '';
  const secretAccessKey = process.env.B2_USAGE_APPLICATION_KEY ?? '';
  const bucket = process.env.B2_BACKUP_BUCKET || 'db-backups';
  let env: Record<string, string> | null;
  try { env = psqlEnv(process.env.RESTORE_TARGET_URL ?? ''); } catch { env = null; } // no default: the database to change is always named
  let result: ReplayResult = { ok: false, code: 'config_missing' };
  if (env && endpoint && accessKeyId && secretAccessKey) {
    const cfg: S3Config = { endpoint, bucket, accessKeyId, secretAccessKey, ...(process.env.B2_REGION ? { region: process.env.B2_REGION } : {}) };
    const target = env;
    result = await replayDeletions({
      listKeys: async () => listAllVersions(cfg).map((o) => o.key),
      sql: async (script) => psql(target, script),
    });
  }
  if (!result.ok) {
    process.stdout.write(`FAIL ${result.code}\n`);
    return 1;
  }
  process.stdout.write(result.familyWithoutOwner ? 'PASS\nNOTE family_without_owner\n' : 'PASS\n');
  return 0;
}

if (import.meta.main) process.exitCode = await main();
