#!/usr/bin/env bash
# Reads the running local Supabase stack and writes SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_DB_URL to
# $GITHUB_ENV for the later steps. The values belong to a throwaway local stack; nothing here is a real secret.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${GITHUB_ENV:?}"
supabase status --workdir backend -o env > "${RUNNER_TEMP}/stack.env"
set -a; . "${RUNNER_TEMP}/stack.env"; set +a
publishable="${PUBLISHABLE_KEY:-${ANON_KEY:-}}"
if [ -z "${API_URL:-}" ] || [ -z "${publishable}" ] || [ -z "${DB_URL:-}" ]; then
  echo "::error::supabase status -o env did not print API_URL, a publishable (or anon) key and DB_URL"
  exit 1
fi
{
  echo "SUPABASE_URL=${API_URL}"
  echo "SUPABASE_PUBLISHABLE_KEY=${publishable}"
  echo "SUPABASE_DB_URL=${DB_URL}"
} >> "${GITHUB_ENV}"
