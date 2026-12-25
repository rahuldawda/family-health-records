#!/usr/bin/env bash
# DIAGNOSIS ONLY (branch ci/diag-swipe-press, never merged). Sourced by run-maestro.sh. Does a swipe that starts on a text field scroll the screen? Synthetic data only.
# Maestro only brings the app to the screen; diag-swipe.mjs does the rest with adb alone.
diag_open_value_sheet() {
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
}

# STORY-009-font-scale, 10 times at font 1.3 and 10 at 2.0, after the first copy is saved, as STORY-009-duplicate-file.sh does it.
diag_story009() {
  local rc=0 scale i pass fail FILE=fhr-fixture-dup.pdf
  adb shell settings put system font_scale 1.0
  adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-dup.pdf > /dev/null
  eval "$(node e2e/support/seed-duplicates.ts duplicates-env)"
  eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
  FLOW_TIMEOUT=600 run_flow STORY-009-first-save -e "WHO=${WHO}" -e "PARENT=${PARENT}" -e "FILE=${FILE}" || { echo "::error title=DIAG swipe::STORY-009-first-save failed"; return 1; }
  eval "$(node e2e/support/seed-duplicates.ts duplicates-sentence "${PARENT}")"
  for scale in 1.3 2.0; do
    adb shell settings put system font_scale "${scale}"
    pass=0; fail=0
    for i in $(seq 1 10); do
      if FLOW_TIMEOUT=600 run_flow STORY-009-font-scale -e "WHO=${WHO}" -e "PARENT=${PARENT}" -e "FILE=${FILE}" -e "SAME_RE=${SAME_RE}" -e "SKIPPED=${SKIPPED}"; then pass=$((pass + 1)); else fail=$((fail + 1)); rc=1; fi
      echo "DIAG RESULT story009-font${scale}: run ${i}: passed ${pass}, failed ${fail}"
    done
    echo "::notice title=DIAG RESULT story009 font ${scale}::STORY-009-font-scale passed ${pass} of 10, failed ${fail}"
    [ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "STORY-009-font-scale at font ${scale}: passed ${pass} of 10" >> "${GITHUB_STEP_SUMMARY}"
  done
  adb shell settings put system font_scale 1.0
  return "${rc}"
}

group_diag_swipe() {
  export DIAG_DIR="${MAESTRO_OUT}/diag"; mkdir -p "${DIAG_DIR}"
  local rc=0
  adb shell settings put system font_scale "${DIAG_SCALE}"
  if [ "${DIAG_PART}" = story009 ]; then diag_story009; return $?; fi
  if [ "${DIAG_PART}" != reason ]; then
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
    diag_open_value_sheet
    FLOW_TIMEOUT=600 run_flow "DIAG-open" -e "HDL_ID=${HDL_ID}" || { echo "::error title=DIAG swipe::the flow to the value sheet failed"; return 1; }
  fi
  if [ "${DIAG_PART}" = behaviour ]; then
    timeout 3000 node scripts/ci/diag-swipe.mjs || rc=1
    # the value sheet, for the reason field
    s114_seed seed-review
    diag_open_value_sheet
    FLOW_TIMEOUT=600 run_flow "DIAG-open" -e "HDL_ID=${HDL_ID}" || { echo "::error title=DIAG swipe::the flow to the value sheet failed"; return 1; }
    DIAG_PART=behaviour-reason timeout 2400 node scripts/ci/diag-swipe.mjs || rc=1
  else
    timeout 3000 node scripts/ci/diag-swipe.mjs || rc=1
  fi
  adb shell settings put system font_scale 1.0
  return "${rc}"
}
