// The "replay deletions" step of a restore (STORY-098 AC8, AC9; threat model SR-70). A dump taken before an account was deleted brings that account back. Run this on the
// restored database, after pg_restore and any pending migrations and BEFORE anyone uses the app: `node ops/restore.ts` (docs/ops/RESTORE.md, Part B).
//
// The markers are objects under `tombstones/` in the backups bucket, written before anything is removed: <account id>.json (a deleted account), profile-<profile id>.json
// (a withdrawn managed profile), refused-<account id>.json (an under-18 refusal). Each is read, and must name the same id inside and a time that is not in the future.
// Hidden versions count: hiding a marker must not bring a person back. The database's own functions do the deleting, so there is one set of rules: refusals first
// (complete_refusal), then accounts (purge_account), then profiles, which are only claimed and hidden here: the deletion job removes their files and rows.
// All or nothing: one transaction. WITHOUT --apply it is a dry run: everything is done and rolled back.
//
// It stops with nothing changed when the listing or a marker cannot be read, the bucket does not look like the backups bucket, any marker is not as written, or a marker
// contradicts the restored database (marker_conflict: a row that is older than its marker says it should be gone, or a refusal of a person who passed the age step).
// A copy more than 30 days old is refused (copy_too_old): its markers may be gone. `decided_without_marker` says the copy holds a deletion that no marker confirms (cancelled
// or undone since, or never carried out): the deletion job would carry it out, so the owner settles it first.
// Output is PASS with fixed NOTE words, or FAIL and a fixed word; never an id, a count, a key or a database message. Exit 0 only for PASS. Only node: built-ins,
// and `aws` and `psql` on PATH.
import { spawnSync } from 'node:child_process';
import { listAllVersions, readNewestVersion, type S3Config } from './s3.ts';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const MARKER = new RegExp(`^tombstones/(?:(profile|refused)-)?(${UUID})\\.json$`);
const DUMP_KEY = /^db-(\d{4}-\d{2}-\d{2})\.dump\.age$/;
const AT = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
// the claims table and its functions; an older restored schema is brought up to date first
export const NEEDED_MIGRATION = '20261222105000';

export type MarkerKind = 'account' | 'profile' | 'refused';
export interface Marker { kind: MarkerKind; id: string; key: string }
export type FailCode = 'config_missing' | 'listing_unreadable' | 'bucket_unexpected' | 'marker_malformed' | 'marker_conflict' | 'copy_too_old' | 'schema_too_old' | 'database_failed';
export type Note = 'would_finish_refusals' | 'would_delete_accounts' | 'would_delete_profiles' | 'run_deletion_job' | 'family_without_owner' | 'decided_without_marker';
export type ReplayResult = { ok: true; notes: Note[] } | { ok: false; code: FailCode };

export interface ReplayDeps {
  /** Every key in the backups bucket, hidden versions included. Throws when it cannot be read. */
  listKeys(): Promise<string[]>;
  /** The body of the newest version of one object, hidden or not. Throws when it cannot be read. */
  readMarker(key: string): Promise<string>;
  /** Runs a script on the restored database and returns what it prints (tuples only). Throws on any error. */
  sql(script: string): Promise<string>;
}

export interface ReplayOptions {
  /** The name of the dump that was restored: db-YYYY-MM-DD.dump.age. */
  dumpKey: string;
  /** False: a dry run, rolled back. */
  apply: boolean;
  now?: Date;
}

/** The markers in a listing, or a code when the listing is not one to act on. */
export function markersIn(keys: string[]): { markers: Marker[] } | { code: FailCode } {
  const names = keys.filter((k) => k.startsWith('tombstones/'));
  // a wrong bucket would list no marker at all and look like "nobody was deleted"
  if (names.length === 0 && !keys.some((k) => DUMP_KEY.test(k))) return { code: 'bucket_unexpected' };
  const found = new Map<string, Marker>();
  for (const key of names) {
    const m = MARKER.exec(key);
    if (!m) return { code: 'marker_malformed' };
    found.set(key, { kind: (m[1] ?? 'account') as MarkerKind, id: m[2]!, key });
  }
  return { markers: [...found.values()] };
}

/** The day (YYYY-MM-DD) a marker was written, or null when its body is not as written: the id of its name and a time that has passed, nothing else. */
export function markerDay(marker: Marker, body: string, now: Date): string | null {
  let doc: unknown;
  try { doc = JSON.parse(body); } catch { return null; }
  if (!doc || typeof doc !== 'object') return null;
  const field = marker.kind === 'profile' ? 'profile_id' : 'account_id';
  const o = doc as Record<string, unknown>;
  if (Object.keys(o).sort().join() !== [field, 'at'].sort().join() || o[field] !== marker.id || typeof o.at !== 'string') return null;
  const at = AT.exec(o.at);
  const time = Date.parse(o.at);
  // five minutes: the clocks of the job and of the machine that restores
  return at && Number.isFinite(time) && time <= now.getTime() + 300_000 ? at[1]! : null;
}

// `id` matched MARKER and `day` matched AT, so they hold digits, hex letters and hyphens only
const list = (rows: (Marker & { day: string })[]): string =>
  `(values ${rows.map((r) => `('${r.kind}', '${r.id}'::uuid, '${r.day}'::date)`).join(',')})`;

const replayScript = (rows: (Marker & { day: string })[], dumpDay: string, apply: boolean): string => `begin;
create temp table replay_markers (kind text, id uuid, day date) on commit drop;
insert into replay_markers select * from ${list(rows)} m;
create temp table replay_notes (note text) on commit drop;
do $replay$
declare
  r record;
  v_open boolean;
begin
  -- a dump taken on a later day than the marker can hold the person only as "decided, not finished"; anything else is not explained and a person must look
  if exists (select 1 from replay_markers m where m.day < '${dumpDay}'::date and (
        (m.kind = 'account' and exists (select 1 from public.accounts a where a.id = m.id)
          and not exists (select 1 from public.deletion_requests q where q.account_id = m.id and q.completed_at is null and q.cancelled_at is null))
     or (m.kind = 'refused' and exists (select 1 from public.accounts a where a.id = m.id)
          and not exists (select 1 from app.deletion_claims c where c.kind = 'refused' and c.subject_id = m.id))
     or (m.kind = 'profile' and exists (select 1 from public.profiles p where p.id = m.id)
          and not exists (select 1 from app.deletion_claims c where c.kind = 'profile' and c.subject_id = m.id))))
     or exists (select 1 from replay_markers m join public.accounts a on a.id = m.id where m.kind = 'refused' and a.age_confirmed_at is not null) then
    raise exception 'marker_conflict';
  end if;

  for r in select distinct id from replay_markers where kind = 'refused' loop
    if exists (select 1 from public.accounts a where a.id = r.id) then
      -- without a profile or a family there is nothing to detach: the loop below removes the sign-in and the account with it
      if exists (select 1 from public.profiles p where p.account_id = r.id) and exists (select 1 from public.memberships m where m.account_id = r.id) then
        insert into app.deletion_claims (kind, subject_id) values ('refused', r.id) on conflict do nothing;
        perform public.complete_refusal(r.id);
      end if;
      insert into replay_notes values ('would_finish_refusals');
    end if;
  end loop;

  for r in select distinct id from replay_markers where kind = 'account' loop
    if exists (select 1 from public.accounts a where a.id = r.id) then
      -- the restored database may hold the request or not: purge_account acts only on one that is 7 days old
      update public.deletion_requests set requested_at = now() - interval '8 days'
       where account_id = r.id and completed_at is null and cancelled_at is null;
      v_open := found;
      if not v_open then
        insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (r.id, now() - interval '8 days', now(), 'app');
      end if;
      if not public.purge_account(r.id) then raise exception 'replay_incomplete'; end if;
      insert into replay_notes values ('would_delete_accounts');
    end if;
  end loop;

  -- signed in but not yet joined when the dump was taken: no account to purge, only the sign-in
  for r in select distinct id from replay_markers where kind <> 'profile' loop
    delete from auth.audit_log_entries where payload->>'actor_id' = r.id::text or payload->'traits'->>'user_id' = r.id::text;
    delete from public.invite_claims c using auth.users u where u.id = r.id and c.email = lower(u.email);
    delete from auth.users where id = r.id;
    if exists (select 1 from auth.users u where u.id = r.id) or exists (select 1 from public.accounts a where a.id = r.id) then
      raise exception 'replay_incomplete';
    end if;
  end loop;

  -- profiles last: a refusal can have detached one. Claimed and hidden now; its files and rows go with the deletion job
  for r in select distinct p.id from replay_markers m join public.profiles p on p.id = m.id where m.kind = 'profile' loop
    if exists (select 1 from public.profiles p where p.id = r.id and p.account_id is not null) then raise exception 'marker_conflict'; end if;
    update public.consent_records set withdrawn_at = greatest(now() - interval '8 days', granted_at)
     where subject_profile_id = r.id and kind in ('managed_adult', 'parental') and withdrawn_at is null;
    insert into app.deletion_claims (kind, subject_id) values ('profile', r.id) on conflict do nothing;
    insert into replay_notes values ('would_delete_profiles');
  end loop;
end
$replay$;
select distinct note from replay_notes order by note;
-- a dump from before a change of owner can hold the old owner, now deleted: the person restoring is told
select 'family_without_owner' from public.groups g where exists (select 1 from public.memberships m where m.group_id = g.id)
  and not exists (select 1 from public.memberships m where m.group_id = g.id and m.role = 'owner') limit 1;
-- before the commit: if this fails, nothing of the replay is kept
${undecidedQuery((kind) => `select id from replay_markers where kind = '${kind}'`)}
${apply ? 'commit' : 'rollback'};
`;

// as long as a marker is certain to be kept (docs/ops/RESTORE.md)
export const MAX_COPY_DAYS = 30;

// what the deletion job would carry out although no marker says it was decided: an open request, or a withdrawn profile nobody claimed
// `marked` gives the ids of the markers of one kind
const undecidedQuery = (marked: (kind: MarkerKind) => string): string => `select 'decided_without_marker' where exists (select 1 from public.deletion_requests q where q.account_id is not null and q.completed_at is null and q.cancelled_at is null
      and q.account_id not in (${marked('account')}))
    or exists (select 1 from public.profiles p where app.profile_withdrawn_at(p.id) is not null and p.id not in (${marked('profile')})
      and not exists (select 1 from app.deletion_claims c where c.kind = 'profile' and c.subject_id = p.id));`;

const words = (out: string): Note[] => out.split('\n').map((l) => l.trim()).filter((l) => l !== '') as Note[];

export async function replayDeletions(deps: ReplayDeps, options: ReplayOptions): Promise<ReplayResult> {
  const dumpDay = DUMP_KEY.exec(options.dumpKey)?.[1];
  if (!dumpDay) return { ok: false, code: 'config_missing' };
  const age = (Date.parse((options.now ?? new Date()).toISOString().slice(0, 10)) - Date.parse(dumpDay)) / 86_400_000;
  if (!(age <= MAX_COPY_DAYS)) return { ok: false, code: 'copy_too_old' };
  let keys: string[];
  try { keys = await deps.listKeys(); } catch { return { ok: false, code: 'listing_unreadable' }; }
  const found = markersIn(keys);
  if ('code' in found) return { ok: false, code: found.code };
  const rows: (Marker & { day: string })[] = [];
  for (const marker of found.markers) {
    let body: string;
    try { body = await deps.readMarker(marker.key); } catch { return { ok: false, code: 'listing_unreadable' }; }
    const day = markerDay(marker, body, options.now ?? new Date());
    if (!day) return { ok: false, code: 'marker_malformed' };
    rows.push({ ...marker, day });
  }
  try {
    const current = await deps.sql(`select count(*) from supabase_migrations.schema_migrations where version = '${NEEDED_MIGRATION}';`);
    if (current.trim() !== '1') return { ok: false, code: 'schema_too_old' };
    // with no marker there is nothing to replay: the check runs alone
    const said = words(await deps.sql(rows.length === 0 ? undecidedQuery(() => 'select null::uuid where false') : replayScript(rows, dumpDay, options.apply)));
    const notes: Note[] = options.apply ? said.filter((n) => n === 'family_without_owner' || n === 'decided_without_marker') : said;
    if (options.apply && said.includes('would_delete_profiles')) notes.unshift('run_deletion_job');
    return { ok: true, notes };
  } catch (e) {
    return { ok: false, code: e instanceof Error && e.message === 'marker_conflict' ? 'marker_conflict' : 'database_failed' };
  }
}

/**
 * The connection goes to psql in its environment, so no password is on a command line. A database that is not on this computer is reached only with the certificate
 * checked (sslmode=verify-full): libpq's default would accept an unencrypted connection. The same rule as backend/supabase/scripts/consent-texts-lib.ts.
 */
export function psqlEnv(url: string): Record<string, string> {
  const u = new URL(url);
  if (u.protocol !== 'postgresql:' && u.protocol !== 'postgres:') throw new Error('not_postgres');
  const sslmode = u.searchParams.get('sslmode');
  const rootCert = u.searchParams.get('sslrootcert');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === '') throw new Error('no_host'); // psql would pick its own default
  const isLocal = host === 'localhost' || host === '::1' || /^127(\.\d{1,3}){3}$/.test(host);
  if (!isLocal && sslmode !== 'verify-full') throw new Error('unverified_connection');
  return {
    PGHOST: host, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)) || 'postgres', ...(sslmode ? { PGSSLMODE: sslmode } : {}),
    ...(rootCert ? { PGSSLROOTCERT: rootCert } : {}),
  };
}

function psql(env: Record<string, string>, script: string): string {
  const r = spawnSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], {
    env: { PATH: process.env.PATH ?? '', ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}), ...env },
    input: script, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 600_000,
  });
  // the message is looked at for one fixed word of this script and dropped: it can name rows
  if (r.status !== 0) throw new Error(/ERROR: +marker_conflict/.test(r.stderr ?? '') ? 'marker_conflict' : 'psql_failed');
  return r.stdout;
}

async function main(): Promise<number> {
  const endpoint = process.env.B2_S3_ENDPOINT ?? '';
  const accessKeyId = process.env.B2_USAGE_KEY_ID ?? '';
  const secretAccessKey = process.env.B2_USAGE_APPLICATION_KEY ?? '';
  const bucket = process.env.B2_BACKUP_BUCKET || 'db-backups';
  let env: Record<string, string> | null;
  try { env = psqlEnv(process.env.RESTORE_TARGET_URL ?? ''); } catch { env = null; } // no default: the database to change is always named
  const dumpKey = process.env.RESTORE_DUMP_KEY ?? '';
  const apply = process.argv.includes('--apply');
  let result: ReplayResult = { ok: false, code: 'config_missing' };
  if (env && endpoint && accessKeyId && secretAccessKey) {
    const cfg: S3Config = { endpoint, bucket, accessKeyId, secretAccessKey, ...(process.env.B2_REGION ? { region: process.env.B2_REGION } : {}) };
    const target = env;
    result = await replayDeletions({
      listKeys: async () => listAllVersions(cfg).map((o) => o.key),
      readMarker: async (key) => readNewestVersion(cfg, key),
      sql: async (script) => psql(target, script),
    }, { dumpKey, apply });
  }
  if (!result.ok) {
    process.stdout.write(`FAIL ${result.code}\n`);
    return 1;
  }
  process.stdout.write([apply ? 'PASS' : 'PASS dry_run', ...result.notes.map((n) => `NOTE ${n}`), ''].join('\n'));
  return 0;
}

if (import.meta.main) process.exitCode = await main();
