#!/usr/bin/env bash
# Monthly restore test (STORY-098 AC6, OD-001, ADR-encryption-readiness B6).
#
# Takes a fresh dump through the same pipeline as the nightly backup, encrypts it to a THROWAWAY key generated here
# (never BACKUP_AGE_RECIPIENTS, and no key that can decrypt stored dumps exists in CI), decrypts it, restores it
# into RESTORE_TARGET_URL (a throwaway local Postgres) and checks two things:
#   1. schemas public and app have the same tables, with the same row count each, as the source the dump was taken from (an empty
#      table is fine; no table at all is not), and so have auth.users and auth.identities (the sign-ins: without them the
#      restored rows belong to nobody who can sign in);
#   2. the newest applied migration equals the newest migration file in main.
# The source can change while the job runs. So one source session opens a REPEATABLE READ transaction, counts in it,
# exports its snapshot and stays open while pg_dump reads that same snapshot: the counts and the dump see the same rows.
# stdout is PASS, or FAIL, followed after FAIL by one "table: <name>" line for each table that differs. No counts and no
# data are ever printed; stderr is silenced: Actions logs are public.
#
# pg_restore's own exit status is not used: restoring a Supabase dump into a plain Postgres always reports ignorable
# errors (extensions and event triggers that Supabase owns). The two checks above are the proof.
set -u
exec 2>/dev/null
trap '' PIPE # a source session that has died is a FAIL, not a silent exit
umask 077

AGE_HEADER='age-encryption.org/v1'
fail() { printf 'FAIL\n'; exit 1; }

work="$(mktemp -d)" || fail
trap 'rm -rf "$work"' EXIT

[ -n "${SUPABASE_DB_POOLER_URL:-}" ] || fail
target="${RESTORE_TARGET_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
repo_root="${REPO_ROOT:-$(git rev-parse --show-toplevel)}"

expected="${EXPECTED_MIGRATION_VERSION:-}"
if [ -z "$expected" ]; then
  expected="$(ls "$repo_root/backend/supabase/migrations" | sed -n 's/^\([0-9][0-9]*\)_.*\.sql$/\1/p' | sort | tail -n 1)"
fi
[ -n "$expected" ] || fail

key="$work/key.txt"
dump="$work/dump.bin"
age-keygen -o "$key" > /dev/null || fail
pub="$(age-keygen -y "$key")" || fail
[ -n "$pub" ] || fail

# One line "<table> <rows>" per table in schema public, per table in schema app (as app.<table>), and for auth.users and auth.identities. query_to_xml runs in the caller's transaction, so in the source
# session it counts in the exported snapshot.
counts_sql="/* fhr:table-counts */
select case n.nspname when 'public' then '' else n.nspname || '.' end || c.relname || ' ' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where (n.nspname in ('public', 'app') or (n.nspname = 'auth' and c.relname in ('users', 'identities')))
   and c.relkind in ('r', 'p') and not c.relispartition
 order by 1;"

# The source session. row_security = off makes a role that would see only some rows fail instead of counting them.
coproc SOURCE { psql "$SUPABASE_DB_POOLER_URL" -X -q -t -A -v ON_ERROR_STOP=1; }
source_out="${SOURCE[0]}"
source_in="${SOURCE[1]}"
printf '%s\n' \
  'set statement_timeout = 0;' \
  'set idle_in_transaction_session_timeout = 0;' \
  'begin isolation level repeatable read read only;' \
  'set local row_security = off;' \
  "$counts_sql" \
  "select 'snapshot:' || pg_export_snapshot();" >&"$source_in" || fail
snapshot=''
: > "$work/source.counts"
while IFS= read -r -t 300 line <&"$source_out"; do
  case "$line" in
    snapshot:*) snapshot="${line#snapshot:}"; break ;;
    ?*) printf '%s\n' "$line" >> "$work/source.counts" ;;
  esac
done
[[ "$snapshot" =~ ^[0-9A-Fa-f-]+$ ]] || fail

# Dump that snapshot, encrypt to the throwaway key.
pg_dump --format=custom --snapshot="$snapshot" "$SUPABASE_DB_POOLER_URL" | age -r "$pub" > "$dump"
st=("${PIPESTATUS[@]}")
[ "${st[0]}" -eq 0 ] && [ "${st[1]}" -eq 0 ] || fail
[ "$(head -c "${#AGE_HEADER}" "$dump")" = "$AGE_HEADER" ] || fail
printf 'commit;\n\\q\n' >&"$source_in"

# The workflow prints the target server's own log into the public job log. By default that server writes a row that fails a check, and the statement, into it: real data. So it logs nothing for these sessions.
quiet='-c log_min_messages=panic -c log_min_error_statement=panic -c log_statement=none -c log_min_duration_statement=-1'
sql() { PGOPTIONS="$quiet" psql "$target" -X -q -t -A -v ON_ERROR_STOP=1 -c "$1"; }
# The same for the server's own background work (autovacuum), which these options do not reach.
sql "/* fhr:quiet-server */ alter system set log_min_messages = 'panic'" > /dev/null || fail
sql '/* fhr:quiet-server */ select pg_reload_conf()' > /dev/null || fail

# Roles that policies and grants in a Supabase dump refer to (a no-op where they already exist).
sql "/* fhr:bootstrap-roles */ do \$\$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','authenticator','supabase_admin','supabase_auth_admin','supabase_storage_admin','supabase_functions_admin','dashboard_user','supabase_read_only_user','pgbouncer'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop; end \$\$" > /dev/null

# Decrypt and restore.
age -d -i "$key" "$dump" | PGOPTIONS="$quiet" pg_restore --no-owner --no-privileges --dbname "$target" > /dev/null
st=("${PIPESTATUS[@]}")
[ "${st[0]}" -eq 0 ] || fail

sql "$counts_sql" > "$work/restored.counts" || fail
# The source must have at least one public table and both sign-in tables: a list that lacks them on both sides would compare equal.
grep -qvE '^(auth|app)\.' "$work/source.counts" || fail
grep -q '^auth\.users ' "$work/source.counts" && grep -q '^auth\.identities ' "$work/source.counts" || fail
# A line found in only one of the two lists is a table that is missing, extra or has another row count. Only its name is printed.
differing="$(sort "$work/source.counts" "$work/restored.counts" | uniq -u | sed 's/ [0-9]*$//' | sort -u)"
if [ -n "$differing" ]; then
  printf 'FAIL\n'
  printf '%s\n' "$differing" | sed -n 's/^\(\(auth\.\)\{0,1\}\(app\.\)\{0,1\}[A-Za-z0-9_]\{1,63\}\)$/table: \1/p'
  exit 1
fi

applied="$(sql "/* fhr:migration-version */ select max(version) from supabase_migrations.schema_migrations")" || fail
[ "$applied" = "$expected" ] || fail

printf 'PASS\n'
