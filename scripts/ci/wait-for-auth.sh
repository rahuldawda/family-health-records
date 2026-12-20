#!/usr/bin/env bash
# Waits until the local Supabase Auth service answers its health endpoint through the API gateway. Used after the CI-only
# trust shim restarts the Auth container. Needs SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (scripts/ci/export-stack-env.sh).
set -euo pipefail
url="${SUPABASE_URL:?}/auth/v1/health"
for i in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H "apikey: ${SUPABASE_PUBLISHABLE_KEY:?}" "${url}" || true)"
  if [ "${code}" = "200" ]; then echo "Auth healthy after ${i} tries"; exit 0; fi
  sleep 2
done
echo "::error::Auth did not become healthy within 120 s (last HTTP ${code:-none})"
docker logs --tail 30 "${AUTH_CONTAINER:-supabase_auth_family-health-records}" 2>&1 | sed 's/^/auth: /' || true
exit 1
