#!/usr/bin/env bash
# Throwaway, branch try/webkit-two only: "Correct this value" at 1280. Every part runs, also when the one before failed.
set -uo pipefail
bad=0
pw() { pnpm --filter @fhr/web exec playwright test --trace off --max-failures 0 --global-timeout 2400000 --reporter list "$@" || bad=1; }
echo "=== diagnosis, Firefox"; pw --project=firefox zz-correct --repeat-each=20
echo "=== the given case, Firefox"; pw --project=firefox auto-accept -g "standard at 1280" --repeat-each=30
echo "=== diagnosis, the other engines"; pw --project=chromium --project=webkit zz-correct --repeat-each=5
exit "${bad}"
