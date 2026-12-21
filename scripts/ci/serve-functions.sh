#!/usr/bin/env bash
# Serves the Edge Functions of the local Supabase stack in the background and waits until they answer.
# Needs: FUNCTIONS_LOG_FILE (the server output goes there; STORY-067 AC13 reads it), GOOGLE_WEB_CLIENT_ID, WEB_ORIGIN (the origin
# create-invite puts in invite links; it answers 500 without it), RUNNER_TEMP.
# Optional: FUNCTIONS_PID_FILE (receives the pid of the serve process), FHR_TEST_OIDC_JWKS_URL (the CI-only JWKS override, scripts/ci docs), FUNCTIONS_ENV_FILE (default $RUNNER_TEMP/functions.env,
# which may already hold the job secrets). Also writes a random RATE_LIMIT_HMAC_KEY to it. The env file lives outside the repository and is never uploaded.
# Optional: MINIO_ENV_FILE (scripts/ci/minio.sh --functions-env): its lines (S3 endpoints, keys, buckets, threshold, TTL of the S3 stand-in) are appended to
# the env file. In CI the log path is also exported to later steps through GITHUB_ENV.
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
if [ -n "${MINIO_ENV_FILE:-}" ]; then
  [ -s "${MINIO_ENV_FILE}" ] || { echo "::error::MINIO_ENV_FILE ${MINIO_ENV_FILE} is missing or empty"; exit 1; }
  cat "${MINIO_ENV_FILE}" >> "${env_file}"
  echo "S3 stand-in settings added to the functions env file ($(grep -c . "${MINIO_ENV_FILE}") lines, values not printed)"
fi
# The upload cap of the E2E stack (S5-A6); unset means the S3 stand-in file's own default stays (minio.sh writes MAX_UPLOAD_BYTES there). It goes AFTER
# the stand-in file and replaces that line: with two MAX_UPLOAD_BYTES lines the later one would win, and the cap the specs and the E2E build use would be ignored.
if [ -n "${E2E_MAX_UPLOAD_BYTES:-}" ]; then
  grep -v '^MAX_UPLOAD_BYTES=' "${env_file}" > "${env_file}.tmp" || true
  mv "${env_file}.tmp" "${env_file}"
  printf 'MAX_UPLOAD_BYTES=%s\n' "${E2E_MAX_UPLOAD_BYTES}" >> "${env_file}"
fi
if [ -n "${GITHUB_ENV:-}" ]; then printf 'FUNCTIONS_LOG_FILE=%s\n' "${FUNCTIONS_LOG_FILE}" >> "${GITHUB_ENV}"; fi
nohup supabase functions serve --workdir "${FHR_SUPABASE_WORKDIR:-backend}" --env-file "${env_file}" > "${FUNCTIONS_LOG_FILE}" 2>&1 &
serve_pid=$!
# The local runner (scripts/ci/test-local.sh) stops what it started, by this pid.
if [ -n "${FUNCTIONS_PID_FILE:-}" ]; then echo "${serve_pid}" > "${FUNCTIONS_PID_FILE}"; fi
echo "functions serve started (pid ${serve_pid}), log ${FUNCTIONS_LOG_FILE}"
for i in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "${SUPABASE_URL:-http://127.0.0.1:54321}/functions/v1/ops-status" || true)"
  case "${code}" in 000|502|503|504) ;; *) echo "functions answered with HTTP ${code} after ${i} tries"; break ;; esac
  sleep 2
done
if [ "${code}" = "000" ] || [ "${code}" = "502" ] || [ "${code}" = "503" ] || [ "${code}" = "504" ]; then
  echo "::error::Edge Functions did not answer within 120 s. Last lines of the serve log follow."
  tail -n 40 "${FUNCTIONS_LOG_FILE}" || true
  exit 1
fi
# Warm every function once: the edge runtime boots a function on its first request, and a test's first call met a 502 while it did
# (PR #13 run 50616944869). An OPTIONS request writes nothing (each function answers its CORS preflight). Up to 30 s per function; a function
# that never answers is reported but does not fail here (its own tests will).
for dir in backend/supabase/functions/*/; do
  name="$(basename "${dir}")"
  case "${name}" in _shared|tests) continue ;; esac
  for j in $(seq 1 15); do
    wc="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -X OPTIONS "${SUPABASE_URL:-http://127.0.0.1:54321}/functions/v1/${name}" || true)"
    case "${wc}" in 000|502|503|504) sleep 2 ;; *) break ;; esac
  done
  echo "warm-up ${name}: HTTP ${wc}"
done
exit 0
