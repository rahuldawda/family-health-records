#!/usr/bin/env bash
# Starts everything the Android flows need besides Supabase itself, for android-flows.yml (the same steps, in the same order, as the `android` job of ci.yml; keep them in step):
# the CI-only sign-in provider and its trust shim, the wait for Auth, MinIO, the Edge Functions, and the E2E build flags. It writes to $GITHUB_ENV for the steps after it.
# Needs: a running `supabase start`, scripts/ci/export-stack-env.sh already run in an earlier step (SUPABASE_* in the environment), the minio-image action, RUNNER_TEMP, GITHUB_ENV.
# CI only: the shim refuses to run outside a GitHub Actions job.
set -euo pipefail

STANDIN_ISSUER=https://accounts.google.com STANDIN_HOST=0.0.0.0 nohup node e2e/support/standin-oidc.ts > "${RUNNER_TEMP}/standin-oidc.log" 2>&1 &
up=0
for i in $(seq 1 30); do
  if curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:54990/.well-known/openid-configuration; then
    echo "STANDIN_URL=http://127.0.0.1:54990" >> "${GITHUB_ENV}"
    echo "sign-in provider up after ${i} tries"
    up=1
    break
  fi
  sleep 1
done
[ "${up}" = 1 ] || { echo "::error::the CI-only sign-in provider did not start"; cat "${RUNNER_TEMP}/standin-oidc.log" || true; exit 1; }

bash backend/supabase/scripts/ci-only/trust-standin.sh
gateway="$(docker network inspect supabase_network_family-health-records -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}')"
echo "FHR_TEST_OIDC_JWKS_URL=http://${gateway}:54990/jwks.json" >> "${GITHUB_ENV}"
bash scripts/ci/wait-for-auth.sh

bash scripts/ci/minio.sh start --functions-env "${RUNNER_TEMP}/minio-functions.env" --test-env "${RUNNER_TEMP}/minio-test.env"
cat "${RUNNER_TEMP}/minio-test.env" >> "${GITHUB_ENV}"
echo "E2E_STORAGE_HOST=${gateway}" >> "${GITHUB_ENV}"

# serve-functions.sh reads these from its environment (in ci.yml they come from the step's env and from GITHUB_ENV of earlier steps)
export FUNCTIONS_ENV_FILE="${RUNNER_TEMP}/functions.env" MINIO_ENV_FILE="${RUNNER_TEMP}/minio-functions.env"
export FHR_TEST_OIDC_JWKS_URL="http://${gateway}:54990/jwks.json"
echo "FUNCTIONS_LOG_FILE=${RUNNER_TEMP}/functions-serve.log" >> "${GITHUB_ENV}"
FUNCTIONS_LOG_FILE="${RUNNER_TEMP}/functions-serve.log" bash scripts/ci/serve-functions.sh

{
  echo "EXPO_PUBLIC_E2E_STANDIN=1"
  echo 'EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS={"blankInkMax":0.2,"blankTextItemsMax":20,"graphAreaMin":0.01,"graphTextItemsMax":100,"minSignals":2,"maxRemovedFraction":0.75,"removalRateTarget":0}'
  echo "EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321"
  echo "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${SUPABASE_PUBLISHABLE_KEY}"
  echo "EXPO_PUBLIC_PRIVACY_CONTACT_NAME=Example Contact Person With A Very Long Name To Wrap"
  echo "EXPO_PUBLIC_PRIVACY_CONTACT_EMAIL=example-person-who-answers-privacy-questions@family-health-records.invalid"
} >> "${GITHUB_ENV}"
