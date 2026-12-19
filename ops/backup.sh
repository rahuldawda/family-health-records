#!/usr/bin/env bash
# Nightly encrypted database dump (STORY-098 AC1-4, ADR-005 item 4, ADR-encryption-readiness B1).
#
# pg_dump (custom format, through the Supabase session pooler) is piped straight into age with recipient PUBLIC keys
# only, so this runner can never decrypt a stored dump. The first bytes of age's output are checked before anything
# is written to disk; only a verified age stream is spooled (as ciphertext) and then uploaded to B2 `db-backups`.
# The upload starts only after pg_dump and age have both exited 0, so a failed dump never replaces a stored one.
#
# stdout is exactly "ok" on success. Nothing from the dump, the database URL or the keys is ever printed.
set -euo pipefail
umask 077

AGE_HEADER='age-encryption.org/v1'

fail() { printf 'error:%s\n' "$1" >&2; exit 1; }

[ -n "${SUPABASE_DB_POOLER_URL:-}" ] || fail config
[ -n "${B2_BACKUP_KEY_ID:-}" ] && [ -n "${B2_BACKUP_APPLICATION_KEY:-}" ] && [ -n "${B2_S3_ENDPOINT:-}" ] || fail config

# Fail closed: without a recipient there is no encryption, so there is no dump.
read -r -a recipients <<< "${BACKUP_AGE_RECIPIENTS:-}"
[ "${#recipients[@]}" -gt 0 ] || fail recipients
recipient_args=()
for r in "${recipients[@]}"; do
  case "$r" in age1*) recipient_args+=(-r "$r") ;; *) fail recipients ;; esac
done

bucket="${B2_BACKUP_BUCKET:-db-backups}"
backup_date="${BACKUP_DATE:-$(date -u +%F)}"
[[ "$backup_date" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || fail date
object="db-${backup_date}.dump.age"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Reads the first bytes of the encrypted stream. Writes nothing unless they are the age header, so plaintext that
# slipped past age never reaches the disk.
spool_checked() {
  local first
  first="$(dd bs=1 count="${#AGE_HEADER}" 2>/dev/null | tr -d '\000')"
  [ "$first" = "$AGE_HEADER" ] || return 1
  { printf '%s' "$first"; cat; } > "$work/dump.bin"
}

pg_dump --format=custom "$SUPABASE_DB_POOLER_URL" 2>/dev/null | age "${recipient_args[@]}" 2>/dev/null | spool_checked || fail dump

# B2 signs for the region in its endpoint (s3.<region>.backblazeb2.com); a local S3 stand-in accepts any region.
region="${B2_REGION:-}"
if [ -z "$region" ] && [[ "$B2_S3_ENDPOINT" =~ ^https://s3\.([a-z0-9-]+)\.backblazeb2\.com/?$ ]]; then region="${BASH_REMATCH[1]}"; fi
export AWS_DEFAULT_REGION="${region:-us-east-1}"
export AWS_ACCESS_KEY_ID="$B2_BACKUP_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$B2_BACKUP_APPLICATION_KEY"
# Newer AWS CLI releases add CRC checksums that some S3-compatible stores reject.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

aws --endpoint-url "$B2_S3_ENDPOINT" s3 cp - "s3://${bucket}/${object}" < "$work/dump.bin" > /dev/null 2>&1 || fail upload

printf 'ok\n'
