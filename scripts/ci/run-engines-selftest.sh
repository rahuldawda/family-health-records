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
timeout 900 maestro test --format junit --output "${MAESTRO_OUT:-${RUNNER_TEMP:-/tmp}}/engines-selftest.xml" e2e/mobile/STORY-006-android-engines.yaml

adb root
adb wait-for-device
adb pull "/data/data/${APP_ID}/files/engines-report.json" "${ENGINES_REPORT}"
test -s "${ENGINES_REPORT}"
echo "engines report pulled: $(wc -c < "${ENGINES_REPORT}") bytes"
