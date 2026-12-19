#!/usr/bin/env bash
# Sourced by every script in this folder. These scripts weaken TLS trust on purpose, for the CI-only stand-in OIDC provider
# (OD-019). They refuse to run anywhere but a GitHub Actions job, against the local Supabase stack's own Auth container.
set -euo pipefail
if [ "${CI:-}" != "true" ] || [ "${GITHUB_ACTIONS:-}" != "true" ]; then
  echo "refused: ci-only script (needs CI=true and GITHUB_ACTIONS=true)" >&2; exit 78
fi
AUTH_CONTAINER=${AUTH_CONTAINER:-supabase_auth_family-health-records}
NETWORK=${NETWORK:-supabase_network_family-health-records}
label=$(docker inspect -f '{{index .Config.Labels "com.supabase.cli.project"}}|{{.Config.Image}}' "$AUTH_CONTAINER" 2>/dev/null || true)
case "$label" in
  # the Supabase CLI pulls the Auth image from Docker Hub locally and from public.ecr.aws on GitHub runners; nothing broader is accepted
  family-health-records\|supabase/gotrue:*|family-health-records\|public.ecr.aws/supabase/gotrue:*) ;;
  *) echo "refused: $AUTH_CONTAINER is not the local Supabase CLI stack's Auth container" >&2; exit 78 ;;
esac
docker network inspect "$NETWORK" >/dev/null 2>&1 || { echo "refused: network $NETWORK not found" >&2; exit 78; }
