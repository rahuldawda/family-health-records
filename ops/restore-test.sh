#!/usr/bin/env bash
# Monthly restore test (STORY-098 AC6, OD-001, ADR-encryption-readiness B6).
#
# Takes a fresh dump through the same pipeline as the nightly backup, encrypts it to a THROWAWAY key generated here
# (never BACKUP_AGE_RECIPIENTS, and no key that can decrypt stored dumps exists in CI), decrypts it, restores it
# into RESTORE_TARGET_URL (a throwaway local Postgres) and checks two things by exit code:
#   1. no table in schema public is empty (and at least one exists);
#   2. the newest applied migration equals the newest migration file in main.
# stdout is exactly PASS or FAIL; stderr is silenced. Nothing else is ever printed: Actions logs are public.
#
# pg_restore's own exit status is not used: restoring a Supabase dump into a plain Postgres always reports ignorable
# errors (extensions and event triggers that Supabase owns). The two checks above are the proof.
set -u
exec 2>/dev/null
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

# Dump, encrypt to the throwaway key.
pg_dump --format=custom "$SUPABASE_DB_POOLER_URL" | age -r "$pub" > "$dump"
st=("${PIPESTATUS[@]}")
[ "${st[0]}" -eq 0 ] && [ "${st[1]}" -eq 0 ] || fail
[ "$(head -c "${#AGE_HEADER}" "$dump")" = "$AGE_HEADER" ] || fail

sql() { psql "$target" -X -q -t -A -v ON_ERROR_STOP=1 -c "$1"; }

# Roles that policies and grants in a Supabase dump refer to (a no-op where they already exist).
sql "/* fhr:bootstrap-roles */ do \$\$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','authenticator','supabase_admin','supabase_auth_admin','supabase_storage_admin','supabase_functions_admin','dashboard_user','supabase_read_only_user','pgbouncer'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop; end \$\$" > /dev/null

# Decrypt and restore.
age -d -i "$key" "$dump" | pg_restore --no-owner --no-privileges --dbname "$target" > /dev/null
st=("${PIPESTATUS[@]}")
[ "${st[0]}" -eq 0 ] || fail

empty="$(sql "/* fhr:empty-tables */
select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
   and (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from (select 1 from %I.%I limit 1) t', n.nspname, c.relname), false, true, '')))[1]::text::int = 0
union all
select 'no_tables' where not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p'))")" || fail
[ -z "$empty" ] || fail

applied="$(sql "/* fhr:migration-version */ select max(version) from supabase_migrations.schema_migrations")" || fail
[ "$applied" = "$expected" ] || fail

printf 'PASS\n'
