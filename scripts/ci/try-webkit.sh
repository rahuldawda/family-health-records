#!/usr/bin/env bash
# Throwaway, branch try/webkit-two only: the two places that failed in WebKit, many times each, and the new specs. Every part runs, also when the one before failed.
set -uo pipefail
bad=0
pw() { pnpm --filter @fhr/web exec playwright test --project=webkit --trace off --max-failures 0 --global-timeout 2400000 --reporter list "$@" || bad=1; }
echo "=== diagnosis"; pw zz-webkit --repeat-each=5
echo "=== place on Back"; pw new-screen-top --repeat-each=30
echo "=== message, the case that failed"; pw undo-keeps-place -g "standard 320 at 100%" --repeat-each=40
echo "=== message, the whole file"; pw undo-keeps-place --repeat-each=3
echo "=== the new specs"; pw still-pointer place-while-reading --repeat-each=5
echo "=== the new specs in the other engines"; pnpm --filter @fhr/web exec playwright test --project=chromium --project=firefox --trace off --max-failures 0 --reporter list still-pointer place-while-reading --repeat-each=2 || bad=1
exit "${bad}"
