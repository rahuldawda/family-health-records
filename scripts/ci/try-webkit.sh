#!/usr/bin/env bash
# Throwaway, branch try/webkit-two only: "Correct this value", repaired, last round.
set -uo pipefail
bad=0
pw() { pnpm --filter @fhr/web exec playwright test --trace off --max-failures 0 --global-timeout 2400000 --reporter list "$@" || bad=1; }
echo "=== the new spec, all engines"; pw sheet-stands-still --repeat-each=3
echo "=== diagnosis, Firefox"; pw --project=firefox zz-correct --repeat-each=10
echo "=== the given case, Firefox"; pw --project=firefox auto-accept -g "standard at 1280" --repeat-each=30
echo "=== the given spec, every case, every engine"; pw auto-accept
echo "=== the other specs of the sheet and of the picture, Chromium"; pw --project=chromium STORY-114 zoom-one-spot answers-settle name-value-in-view review-frame
exit "${bad}"
