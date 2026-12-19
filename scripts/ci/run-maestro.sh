#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job).
# Needs on the environment: APK_PATH, MAESTRO_OUT. Maestro and adb are on PATH.
# Flow order matters: the English smoke first, then the pseudo-locale flow with the per-app
# locale en-XA set, and the locale reset afterwards (SLICE1_ACCEPTANCE section 8).
set -euo pipefail

APP_ID="dev.fhr.app" # placeholder package name until OD-022
FLOW_DIR="e2e/mobile"

bash scripts/ci/timing.sh mark "emulator booted (since the AVD mark)"

mkdir -p "${MAESTRO_OUT}"
adb shell getprop ro.build.version.sdk | tr -d '\r' | sed 's/^/emulator API level: /'

adb install -r "${APK_PATH}"
bash scripts/ci/timing.sh mark "adb install"

reset_locale() {
  # Omitting --locales clears the per-app locale. UNVERIFIED on API 36; the AVD is thrown away anyway.
  adb shell cmd locale set-app-locales "${APP_ID}" || true
}
trap reset_locale EXIT

run_flow() {
  local name="$1"
  timeout 240 maestro test \
    --format junit \
    --output "${MAESTRO_OUT}/${name}.xml" \
    --debug-output "${MAESTRO_OUT}/${name}-debug" \
    "${FLOW_DIR}/${name}.yaml"
  bash scripts/ci/timing.sh mark "flow ${name}"
}

# The device locale must be English for the first flow.
reset_locale
run_flow "STORY-095-api36-smoke"

adb shell cmd locale set-app-locales "${APP_ID}" --locales en-XA
run_flow "STORY-093-pseudo-locale"
