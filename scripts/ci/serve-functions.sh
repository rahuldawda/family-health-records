#!/usr/bin/env bash
# Serves the Edge Functions of the local Supabase stack in the background and waits until they answer.
# Needs: FUNCTIONS_LOG_FILE (the server output goes there; STORY-067 AC13 reads it), GOOGLE_WEB_CLIENT_ID, WEB_ORIGIN (the origin
# create-invite puts in invite links; it answers 500 without it), RUNNER_TEMP.
# Optional: FHR_TEST_OIDC_JWKS_URL (the CI-only JWKS override, scripts/ci docs), FUNCTIONS_ENV_FILE (default $RUNNER_TEMP/functions.env,
# which may already hold the job secrets). Also writes a random RATE_LIMIT_HMAC_KEY to it. The env file lives outside the repository and is never uploaded.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${FUNCTIONS_LOG_FILE:?}" "${GOOGLE_WEB_CLIENT_ID:?}" "${WEB_ORIGIN:?}"
env_file="${FUNCTIONS_ENV_FILE:-${RUNNER_TEMP}/functions.env}"
umask 077
# Rate limits are keyed with an HMAC (the functions answer 503 without RATE_LIMIT_HMAC_KEY, at least 32 characters). A random key per
# run, masked in the log and never printed; it lives only in the env file.
rate_limit_key="$(openssl rand -hex 32)"
echo "::add-mask::${rate_limit_key}"
# The R13 contract test computes the handover-email HMAC itself, so later steps in this job get the same throwaway key (masked above).
if [ -n "${GITHUB_ENV:-}" ]; then printf 'RATE_LIMIT_HMAC_KEY=%s\n' "${rate_limit_key}" >> "${GITHUB_ENV}"; fi
{
  printf 'RATE_LIMIT_HMAC_KEY=%s\n' "${rate_limit_key}"
} >> "${env_file}"
{
  printf 'GOOGLE_WEB_CLIENT_ID=%s\n' "${GOOGLE_WEB_CLIENT_ID}"
  printf 'WEB_ORIGIN=%s\n' "${WEB_ORIGIN}"
  if [ -n "${FHR_TEST_OIDC_JWKS_URL:-}" ]; then printf 'FHR_TEST_OIDC_JWKS_URL=%s\n' "${FHR_TEST_OIDC_JWKS_URL}"; fi
} >> "${env_file}"
nohup supabase functions serve --workdir backend --env-file "${env_file}" > "${FUNCTIONS_LOG_FILE}" 2>&1 &
echo "functions serve started (pid $!), log ${FUNCTIONS_LOG_FILE}"
for i in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "${SUPABASE_URL:-http://127.0.0.1:54321}/functions/v1/ops-status" || true)"
  case "${code}" in 000|502|503|504) ;; *) echo "functions answered with HTTP ${code} after ${i} tries"; exit 0 ;; esac
  sleep 2
done
echo "::error::Edge Functions did not answer within 120 s. Last lines of the serve log follow."
tail -n 40 "${FUNCTIONS_LOG_FILE}" || true
exit 1
