#!/usr/bin/env bash
# End-to-end proof of the backup and restore pipeline against REAL tools (not the fakes the unit tests use).
# NOT a protected test: a CI helper for the `db` job, run after `supabase start` (TEST_STRATEGY section 10,
# slice-1 spike "pg_dump through the Supabase session pooler", ADR-005).
#
#   1. starts a MinIO container as the S3 stand-in for B2, and a second throwaway Postgres as the restore target;
#   2. ops/backup.sh: real pg_dump (through the pooler in session mode when SUPABASE_DB_POOLER_URL is set,
#      otherwise the direct local URL) | real age (throwaway recipient) | upload to MinIO;
#   3. checks the stored object is an age file, that ops/check-stored-dump.ts (listing only) and ops/retention-check.ts accept it,
#      and that the throwaway key opens it into a readable pg_dump archive;
#   4. ops/restore-test.sh: dumps again, restores into the second Postgres, expects PASS.
#
# Needs on PATH: docker, pg_dump / pg_restore / psql / pg_isready (same major as the local database), age,
# age-keygen, aws, node (26). Everything is local and throwaway; only status words are printed.
#
# Env (all optional):
#   LOCAL_DB_URL             direct local database URL, default postgresql://postgres:postgres@127.0.0.1:54322/postgres
#   SUPABASE_DB_POOLER_URL   session-mode pooler URL of the local stack; default: LOCAL_DB_URL (reported as "direct")
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
local_db="${LOCAL_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
source_url="${SUPABASE_DB_POOLER_URL:-$local_db}"
if [ -n "${SUPABASE_DB_POOLER_URL:-}" ]; then via='session pooler'; else via='direct connection (no pooler configured)'; fi
# This script writes to the database: refuse one that is not on this computer (docs/CI.md, "Local databases only").
node "$repo_root/e2e/support/local-only.ts" "$local_db" "$source_url"

# Images pinned by digest, read from Docker Hub on 19 Dec 2026.
# MinIO: the minio/minio image is no longer published on Docker Hub; this is Bitnami's frozen legacy copy of release
# 2025.7.23, used only as a throwaway S3 stand-in on localhost.
MINIO_IMAGE='bitnamilegacy/minio:2025.7.23-debian-12-r5@sha256:6dabb4a2088c9a79908de3bc05f4586c23ad2182c8908e7e3acbf61c1467fb20'
PG_IMAGE="${RESTORE_PG_IMAGE:-postgres:17@sha256:1b1eb5b6a5814539681da4115da7c68dba070af277f94e0a771b05d3b2ff4b3a}"
minio_port=19000
pg_port=54399

for tool in docker pg_dump pg_restore psql pg_isready age age-keygen aws node curl openssl; do
  command -v "$tool" > /dev/null || { printf 'missing tool: %s\n' "$tool" >&2; exit 2; }
done

work="$(mktemp -d)"
suffix="$$"
minio_name="fhr-minio-$suffix"
pg_name="fhr-restore-pg-$suffix"
cleanup() {
  docker rm -f "$minio_name" "$pg_name" > /dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
umask 077

step() { printf '== %s\n' "$1"; }

minio_user="fhr$(openssl rand -hex 6)"
minio_pass="$(openssl rand -hex 16)"

step 'start MinIO (S3 stand-in for B2) and the throwaway restore Postgres'
docker run -d --name "$minio_name" -p "127.0.0.1:${minio_port}:9000" \
  -e MINIO_ROOT_USER="$minio_user" -e MINIO_ROOT_PASSWORD="$minio_pass" -e MINIO_DEFAULT_BUCKETS=db-backups \
  "$MINIO_IMAGE" > /dev/null
docker run -d --name "$pg_name" -p "127.0.0.1:${pg_port}:5432" -e POSTGRES_PASSWORD=restore "$PG_IMAGE" > /dev/null
for _ in $(seq 1 60); do
  curl -fsS "http://127.0.0.1:${minio_port}/minio/health/live" > /dev/null 2>&1 && pg_isready -q -h 127.0.0.1 -p "$pg_port" -U postgres && break
  sleep 2
done
curl -fsS "http://127.0.0.1:${minio_port}/minio/health/live" > /dev/null
pg_isready -q -h 127.0.0.1 -p "$pg_port" -U postgres

export AWS_ACCESS_KEY_ID="$minio_user" AWS_SECRET_ACCESS_KEY="$minio_pass" AWS_DEFAULT_REGION=us-east-1
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
endpoint="http://127.0.0.1:${minio_port}"
# The bucket may take a moment to appear; create it if the image did not.
aws --endpoint-url "$endpoint" s3 mb s3://db-backups > /dev/null 2>&1 || true

step 'give the public tables rows, so the restore test compares real counts (job_heartbeats is the slice 1 table)'
psql "$local_db" -X -q -v ON_ERROR_STOP=1 -c "insert into public.job_heartbeats (job, last_run_at)
  select j, now() from unnest(array['keep-alive','backup','restore-test','usage','purge']) as j
  on conflict (job) do update set last_run_at = excluded.last_run_at" > /dev/null \
  || printf 'note: could not seed public.job_heartbeats (table missing?)\n' >&2
# Slice 2 added nine tables; one synthetic row each, in foreign-key order (CI-only fixture, never applied to a real project).
psql "$local_db" -X -q -v ON_ERROR_STOP=1 -f "$repo_root/scripts/ci/restore-fixture.sql" > /dev/null

step "backup: pg_dump through the ${via}, age, upload"
age-keygen -o "$work/backup-key.txt" > /dev/null 2>&1
recipient="$(age-keygen -y "$work/backup-key.txt")"
backup_date="$(date -u +%F)"
out="$(SUPABASE_DB_POOLER_URL="$source_url" BACKUP_AGE_RECIPIENTS="$recipient" \
  B2_BACKUP_KEY_ID="$minio_user" B2_BACKUP_APPLICATION_KEY="$minio_pass" B2_S3_ENDPOINT="$endpoint" \
  B2_BACKUP_BUCKET=db-backups BACKUP_DATE="$backup_date" bash "$repo_root/ops/backup.sh")"
[ "$out" = 'ok' ] || { printf 'backup.sh printed unexpected output\n' >&2; exit 1; }
printf 'backup: ok\n'

step 'stored object: age header, check-stored-dump, retention-check, and the throwaway key opens it'
object="db-${backup_date}.dump.age"
# Download once to a file: reading only part of a pipe (head, pg_restore --list) kills aws with SIGPIPE (exit 141)
# under pipefail once the dump outgrows the pipe buffer (slice 3, PR #13 run 50596233914).
aws --endpoint-url "$endpoint" s3 cp "s3://db-backups/${object}" "$work/stored.dump.age" > /dev/null
head="$(head -c 21 "$work/stored.dump.age")"
[ "$head" = 'age-encryption.org/v1' ] || { printf 'stored object has no age header\n' >&2; exit 1; }
check="$(B2_S3_ENDPOINT="$endpoint" B2_BACKUP_BUCKET=db-backups B2_USAGE_KEY_ID="$minio_user" B2_USAGE_APPLICATION_KEY="$minio_pass" B2_REGION=us-east-1 node "$repo_root/ops/check-stored-dump.ts" || true)"
[ "$check" = 'PASS' ] || { printf 'check-stored-dump: %s\n' "$check" >&2; exit 1; }
printf 'check-stored-dump: PASS\n'
retention="$(aws --endpoint-url "$endpoint" s3api list-object-versions --bucket db-backups --query 'Versions[].{key:Key,lastModified:LastModified}' --output json | node "$repo_root/ops/retention-check.ts" --stdin || true)"
[ "$retention" = 'PASS' ] || { printf 'retention-check: %s\n' "$retention" >&2; exit 1; }
printf 'retention-check: PASS\n'
age -d -i "$work/backup-key.txt" -o "$work/stored.dump" "$work/stored.dump.age"
pg_restore --list "$work/stored.dump" > /dev/null
rm -f "$work/stored.dump" "$work/stored.dump.age"
printf 'decrypt and list: ok\n'

step 'restore test into the second Postgres'
verdict="$(SUPABASE_DB_POOLER_URL="$source_url" RESTORE_TARGET_URL="postgresql://postgres:restore@127.0.0.1:${pg_port}/postgres" \
  REPO_ROOT="$repo_root" bash "$repo_root/ops/restore-test.sh" || true)"
printf 'restore-test: %s\n' "$verdict"
[ "$verdict" = 'PASS' ] || exit 1

printf 'PIPELINE PASS (dump via %s)\n' "$via"
