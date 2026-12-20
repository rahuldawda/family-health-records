#!/usr/bin/env bash
# Reads the running local Supabase stack and writes SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_DB_URL to
# $GITHUB_ENV for the later steps. The values belong to a throwaway local stack; nothing here is a real secret.
# `--print` (the local runner, scripts/ci/test-local.sh) writes the same three lines to stdout instead and needs only $TMPDIR.
set -euo pipefail
print_only=false; [ "${1:-}" = "--print" ] && print_only=true
if [ "${print_only}" = true ]; then : "${FHR_STACK_ENV_TMP:?}"; else : "${RUNNER_TEMP:?}" "${GITHUB_ENV:?}"; fi
stack_env="${FHR_STACK_ENV_TMP:-${RUNNER_TEMP:-}}/stack.env"
supabase status --workdir "${FHR_SUPABASE_WORKDIR:-backend}" -o env > "${stack_env}"
set -a; . "${stack_env}"; set +a
publishable="${PUBLISHABLE_KEY:-${ANON_KEY:-}}"
if [ -z "${API_URL:-}" ] || [ -z "${publishable}" ] || [ -z "${DB_URL:-}" ]; then
  echo "::error::supabase status -o env did not print API_URL, a publishable (or anon) key and DB_URL"
  exit 1
fi
{
  echo "SUPABASE_URL=${API_URL}"
  echo "SUPABASE_PUBLISHABLE_KEY=${publishable}"
  echo "SUPABASE_DB_URL=${DB_URL}"
} | if [ "${print_only}" = true ]; then cat; else cat >> "${GITHUB_ENV}"; fi
