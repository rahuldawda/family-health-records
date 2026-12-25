#!/usr/bin/env bash
# DIAGNOSIS ONLY (branch ci/diag-swipe-press, never merged). Sourced by run-maestro.sh. Does a swipe that starts on a text field scroll the screen? Synthetic data only.
# Maestro only brings the app to the screen; diag-swipe.mjs does the rest with adb alone.
group_diag_swipe() {
  export DIAG_DIR="${MAESTRO_OUT}/diag"; mkdir -p "${DIAG_DIR}"
  local rc=0
  adb shell settings put system font_scale "${DIAG_SCALE}"
  if [ "${DIAG_PART}" = doctor ]; then
    adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-dup.pdf > /dev/null
    eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
    cat > e2e/mobile/DIAG-open.yaml << 'YAML'
appId: dev.fhr.app
---
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: "${WHO}" } }
- runFlow: { file: subflows/open-review.yaml, env: { FILE: fhr-fixture-dup.pdf, PERSON_ID: "${PARENT}" } }
YAML
    FLOW_TIMEOUT=600 run_flow "DIAG-open" -e "WHO=${WHO}" -e "PARENT=${PARENT}" || { echo "::error title=DIAG swipe::the flow to the review screen failed"; return 1; }
  else
    s114_seed seed-review
    cat > e2e/mobile/DIAG-open.yaml << 'YAML'
appId: dev.fhr.app
---
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: { file: subflows/open-trends.yaml }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: trends-row-HDL_C } }
- tapOn: { id: trends-row-HDL_C }
- extendedWaitUntil: { visible: { id: trend-title }, timeout: 60000 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: trend-list-toggle-1 } }
- tapOn: { id: trend-list-toggle-1 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: "trend-row-change-${HDL_ID}" } }
- tapOn: { id: "trend-row-change-${HDL_ID}" }
- extendedWaitUntil: { visible: { id: value-sheet }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: value-loading }, timeout: 30000 }
YAML
    FLOW_TIMEOUT=600 run_flow "DIAG-open" -e "HDL_ID=${HDL_ID}" || { echo "::error title=DIAG swipe::the flow to the value sheet failed"; return 1; }
  fi
  timeout 3000 node scripts/ci/diag-swipe.mjs || rc=1
  adb shell settings put system font_scale 1.0
  return "${rc}"
}
