#!/usr/bin/env bash
# Throwaway, branch try/webkit-two only. Every part runs, also when the one before failed.
set -uo pipefail
bad=0
pw() { pnpm --filter @fhr/web exec playwright test --project=webkit --trace off --max-failures 0 --global-timeout 2400000 --reporter list "$@" || bad=1; }
echo "=== place on Back"; pw new-screen-top --repeat-each=30
echo "=== the new specs"; pw still-pointer place-while-reading --repeat-each=10
echo "=== the new specs and the given one in the other engines"; pnpm --filter @fhr/web exec playwright test --project=chromium --project=firefox --trace off --max-failures 0 --reporter list still-pointer place-while-reading new-screen-top --repeat-each=3 || bad=1
echo "=== message, the case that failed"; pw undo-keeps-place -g "standard 320 at 100%" --repeat-each=30
echo "=== message, the whole file"; pw undo-keeps-place --repeat-each=2
exit "${bad}"
