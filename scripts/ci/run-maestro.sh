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

# The pseudo-locale is set as the emulator's SYSTEM locale, not per app: the protected flow starts
# with launchApp clearState, and clearing app data also clears a per-app locale (CI run 50491455295:
# the app showed English). A system locale survives the data clear. google_apis images allow adb root.
set_system_locale() {
  adb root > /dev/null
  adb wait-for-device
  adb shell setprop persist.sys.locale "$1"
  adb shell setprop ctl.restart zygote
  adb wait-for-device
  # sys.boot_completed stays 1 across a zygote restart, so wait for the package manager instead.
  sleep 15
  for _ in $(seq 1 60); do adb shell pm path "${APP_ID}" > /dev/null 2>&1 && break; sleep 2; done
  sleep 5
  echo "system locale: $(adb shell getprop persist.sys.locale | tr -d '\r')"
}
reset_locale() {
  set_system_locale en-US || true
}

run_flow() {
  local name="$1"
  timeout 240 maestro test \
    --format junit \
    --output "${MAESTRO_OUT}/${name}.xml" \
    --debug-output "${MAESTRO_OUT}/${name}-debug" \
    "${FLOW_DIR}/${name}.yaml"
  bash scripts/ci/timing.sh mark "flow ${name}"
}

# The device locale is English (en-US) on a fresh AVD for the first flow.
run_flow "STORY-095-api36-smoke"

set_system_locale en-XA
bash scripts/ci/timing.sh mark "system locale en-XA (zygote restart)"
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
