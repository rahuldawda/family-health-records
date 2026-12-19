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

# Design evidence, not a test: screenshots of the synthetic home screen for the design review
# (light, dark, 200% font, en-XA). They hold no data. Failures here never fail the job.
shoot() {
  sleep 3
  adb exec-out screencap -p > "${MAESTRO_OUT}/screens/$1.png" || true
}
relaunch() {
  adb shell am force-stop "${APP_ID}" || true
  adb shell monkey -p "${APP_ID}" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1 || true
}
mkdir -p "${MAESTRO_OUT}/screens"
{
  shoot "en-XA-light"
  reset_locale
  relaunch; shoot "en-light"
  adb shell cmd uimode night yes; relaunch; shoot "en-dark"
  adb shell settings put system font_scale 2.0; relaunch; shoot "en-dark-font-200"
  adb shell cmd uimode night no; relaunch; shoot "en-light-font-200"
  adb shell settings put system font_scale 1.0
} || true
bash scripts/ci/timing.sh mark "design screenshots"
