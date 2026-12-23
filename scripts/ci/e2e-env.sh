#!/usr/bin/env bash
# CI-only dummy values that backend/supabase/config.toml reads with env() when `supabase start` runs (the same two values as the top of ci.yml). They are not secrets: the local stack is
# thrown away with the runner, and the client id is the audience that the CI-only sign-in provider puts in its tokens (OD-019). Writes to $GITHUB_ENV.
set -euo pipefail
{
  echo "GOOGLE_WEB_CLIENT_ID=fhr-standin-client"
  echo "SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=ci-dummy-not-a-secret"
} >> "${GITHUB_ENV:?this script writes to GITHUB_ENV and runs in a GitHub Actions job}"
