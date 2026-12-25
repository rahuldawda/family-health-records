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

# Where every element of the screens with text fields sits, on main's APK and on the fix's, in one emulator. DIAG_LOOK: standard or calm.
diag_open() { # $1: screen name, the rest: run_flow args. The flow is in e2e/mobile/DIAG-open.yaml.
  local screen="$1"; shift
  FLOW_TIMEOUT=600 run_flow "DIAG-open" "$@" || { echo "::error title=DIAG positions::the flow to ${screen} (${side}) failed"; return 1; }
  node scripts/ci/diag-positions.mjs "${side}" "${screen}"
}
diag_flow_file() { { printf 'appId: dev.fhr.app\n---\n'; cat; } > e2e/mobile/DIAG-open.yaml; }
diag_positions() {
  local rc=0 side apk calm="" family=seed-owner-family
  [ "${DIAG_LOOK}" != calm ] || { calm=-calm; family=seed-calm-family; }
  rm -f "${DIAG_DIR}/positions.jsonl"
  for side in main fix; do
    apk="${RUNNER_TEMP}/android-e2e/app-fix.apk"; [ "${side}" = fix ] || apk="${RUNNER_TEMP}/android-e2e-main/app-fix.apk"
    echo "DIAG positions ${side}: apk sha256 $(sha256sum "${apk}" | cut -c1-16)"
    adb install -r -d "${apk}" || { echo "::error::install of ${side} failed"; return 1; }

    adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-dup.pdf > /dev/null
    eval "$(node e2e/support/seed-duplicates.ts seed-duplicates ${calm:+calm} | sed 's/^/export /')"
    diag_flow_file << 'YAML'
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: "${WHO}" } }
- runFlow: { file: subflows/open-review.yaml, env: { FILE: fhr-fixture-dup.pdf, PERSON_ID: "${PARENT}" } }
YAML
    diag_open upload-review -e "WHO=${WHO}" -e "PARENT=${PARENT}" || rc=1

    s114_seed "seed-review${calm}"
    diag_open_value_sheet
    [ "${DIAG_LOOK}" != calm ] || sed -i -e 's/trends-row-HDL_C/trends-preset-cholesterol/g' e2e/mobile/DIAG-open.yaml
    cat >> e2e/mobile/DIAG-open.yaml << 'YAML'
- runFlow: { file: subflows/find-in-sheet.yaml, env: { ID: value-correct } }
- tapOn: { id: value-correct }
- runFlow: { file: subflows/find-in-sheet.yaml, env: { ID: correct-field } }
YAML
    diag_open correct-value -e "HDL_ID=${HDL_ID}" || rc=1
    diag_flow_file << 'YAML'
- runFlow: { file: subflows/find-in-sheet.yaml, env: { ID: correct-field } }
- tapOn: { id: correct-field }
- eraseText: 20
- inputText: "39"
- runFlow: { file: subflows/find-in-sheet.yaml, env: { ID: correct-next } }
- tapOn: { id: correct-next }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: reason-option-other } }
- tapOn: { id: reason-option-other }
YAML
    diag_open reason-step || rc=1

    seed_review "seed-review${calm}"
    diag_flow_file << 'YAML'
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: review-card-check } }
- tapOn: { id: review-card-check }
- extendedWaitUntil: { visible: { id: review-title }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: review-loading }, timeout: 30000 }
- runFlow: { file: subflows/find-on-screen.yaml, env: { ID: review-start } }
- tapOn: { id: review-start }
- extendedWaitUntil: { visible: { id: review-check-title }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: review-crop-loading }, timeout: 60000 }
- scrollUntilVisible: { element: { id: review-no }, direction: DOWN, centerElement: true, timeout: 20000 }
- extendedWaitUntil: { visible: { id: review-no, enabled: true }, timeout: 60000 }
- tapOn: { id: review-no }
- extendedWaitUntil: { visible: { id: review-change }, timeout: 15000 }
YAML
    diag_open no-change-it || rc=1

    if [ "${DIAG_LOOK}" != calm ]; then
    seed_b "seed-trends${calm}"
    {
      echo '- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }'
      echo '- runFlow: { file: subflows/open-trends.yaml }'
      if [ "${DIAG_LOOK}" = calm ]; then
        echo '- scrollUntilVisible: { element: { id: trends-more }, direction: DOWN, timeout: 60000 }'
        echo '- tapOn: { id: trends-more }'
      fi
      echo '- scrollUntilVisible: { element: { id: trends-search }, direction: DOWN, timeout: 60000 }'
    } | diag_flow_file
    diag_open trends || rc=1
    fi

    # the owner alone with one card; for Calm the look is set in the database
    seed_b seed-emergency-alone
    [ "${DIAG_LOOK}" != calm ] || psql "${SUPABASE_DB_URL}" -q -c "update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now()"
    diag_flow_file << 'YAML'
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: home-emergency } }
- tapOn: { id: home-emergency }
- extendedWaitUntil: { visible: { id: ec-card }, timeout: 15000 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: ec-edit } }
- tapOn: { id: ec-edit }
- extendedWaitUntil: { visible: { id: ec-form }, timeout: 15000 }
YAML
    diag_open edit-emergency-card || rc=1

    if [ "${DIAG_LOOK}" != calm ]; then
    seed_s3 "${family}"
    diag_flow_file << 'YAML'
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: subflows/open-family.yaml
- tapOn: { id: family-add }
- extendedWaitUntil: { visible: { id: add-title }, timeout: 15000 }
YAML
    diag_open add-person || rc=1
    fi
  done
  node scripts/ci/diag-positions.mjs compare || rc=1
  adb shell settings put system font_scale 1.0
  return "${rc}"
}

group_diag_swipe() {
  export DIAG_DIR="${MAESTRO_OUT}/diag"; mkdir -p "${DIAG_DIR}"
  local rc=0 side apk
  adb shell settings put system font_scale "${DIAG_SCALE}"
  if [ "${DIAG_PART}" = story009 ]; then diag_story009; return $?; fi
  if [ "${DIAG_PART}" = positions ]; then diag_positions; return $?; fi
  if [ "${DIAG_PART}" != reason ] && [ "${DIAG_PART}" != sec166 ]; then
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
  if [ "${DIAG_PART}" = wayback ] || [ "${DIAG_PART}" = sideways ]; then
    # the same trials on main's APK and then on the fix's: the flow to the screen runs again after each install
    for side in main fix; do
      apk="${RUNNER_TEMP}/android-e2e/app-fix.apk"; [ "${side}" = fix ] || apk="${RUNNER_TEMP}/android-e2e-main/app-fix.apk"
      adb install -r -d "${apk}" || { echo "::error::install of ${side} failed"; return 1; }
      eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
      FLOW_TIMEOUT=600 run_flow "DIAG-open" -e "WHO=${WHO}" -e "PARENT=${PARENT}" || { echo "::error title=DIAG swipe::the flow to the review screen failed (${side})"; return 1; }
      DIAG_APK="${side}" timeout 1500 node scripts/ci/diag-swipe.mjs || rc=1
    done
  elif [ "${DIAG_PART}" = behaviour ]; then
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
