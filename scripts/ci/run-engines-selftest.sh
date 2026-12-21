#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job), S5-A5 gate 3. Needs on the environment: APK_PATH, ENGINES_REPORT (where to put the report).
# Installs the E2E APK, runs the Maestro flow e2e/mobile/STORY-006-android-engines.yaml (it opens the CI-only self-test screen and waits for it to finish), then pulls files/engines-report.json
# from the app's folder. The report is checked afterwards by scripts/ci/check-engines-report.mjs. The fixtures are inside the E2E build (the flow starts with clearState, which would remove pushed files).
# UNVERIFIED: `adb root` works on this emulator image (google_apis, not a Play image). If it does not, the pull fails and so does this step: no report, no pass.
set -euo pipefail

APP_ID="dev.fhr.app"
: "${APK_PATH:?}" "${ENGINES_REPORT:?}"
mkdir -p "$(dirname "${ENGINES_REPORT}")"

adb install -r "${APK_PATH}"
JUNIT="${MAESTRO_OUT:-${RUNNER_TEMP:-/tmp}}/engines-selftest.xml"
rc=0
timeout 900 maestro test --format junit --output "${JUNIT}" --debug-output "${MAESTRO_OUT:-${RUNNER_TEMP:-/tmp}}/engines-debug" e2e/mobile/STORY-006-android-engines.yaml || rc=$?
if [ "${rc}" -ne 0 ]; then
  # Synthetic files only, no real data: say why the flow failed (what Maestro reports, whether the link resolves, what the app logged as fatal).
  echo "--- maestro junit"; head -c 4000 "${JUNIT}" 2> /dev/null || true
  echo "--- which activity the self-test link resolves to"
  adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "fhr-e2e://engines-selftest" 2>&1 | tr -d '\r' || true
  echo "--- last stage the self-test reached (files/engines-report.json while it runs)"; adb root > /dev/null 2>&1 || true; adb wait-for-device; adb shell cat "/data/data/${APP_ID}/files/engines-report.json" 2>&1 | head -c 1500 || true; echo
  echo "--- is the app running, and what is on the screen (ids and texts of the view hierarchy)"
  adb shell pidof "${APP_ID}" 2>&1 | tr -d '\r' || true
  adb shell uiautomator dump /sdcard/fhr-ui.xml > /dev/null 2>&1 || true
  adb shell cat /sdcard/fhr-ui.xml 2>/dev/null | grep -o 'resource-id="[^"]*"\|text="[^"]*"\|package="[^"]*"' | sort -u | head -40 || true
  echo "--- crash buffer"; adb logcat -d -b crash -t 80 2>&1 | tr -d '\r' | cut -c1-300 || true
  echo "--- was the link delivered to the app, and what did the app log (Maestro's own lines left out)"
  adb logcat -d -t 6000 2>&1 | tr -d '\r' | grep -v "Maestro" | grep -E "fhr-e2e|engines-selftest|link_received|ReactNativeJS|FhrPdf|AndroidRuntime|Hermes|ActivityTaskManager.*dev.fhr|ActivityRecord.*dev.fhr" | cut -c1-300 | tail -60 || true
  exit "${rc}"
fi

adb root
adb wait-for-device
adb pull "/data/data/${APP_ID}/files/engines-report.json" "${ENGINES_REPORT}"
test -s "${ENGINES_REPORT}"
echo "engines report pulled: $(wc -c < "${ENGINES_REPORT}") bytes"
