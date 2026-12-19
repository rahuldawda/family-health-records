#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job).
# Needs on the environment: APK_PATH, MAESTRO_OUT. Maestro and adb are on PATH.
# Flow order matters: the English smoke first, in the emulator's English system locale, then the
# pseudo-locale flow with the SYSTEM locale set to en-XA (SLICE1_ACCEPTANCE section 8). Emulator
# state (locale, night mode, font scale) is restored on every exit path.
set -euo pipefail

APP_ID="dev.fhr.app" # placeholder package name until OD-022
FLOW_DIR="e2e/mobile"

bash scripts/ci/timing.sh mark "emulator booted (since the AVD mark)"

mkdir -p "${MAESTRO_OUT}"
adb shell getprop ro.build.version.sdk | tr -d '\r' | sed 's/^/emulator API level: /'
echo "screen: $(adb shell wm size | tr -d '\r' | sed 's/.*: //'), density $(adb shell wm density | tr -d '\r' | sed 's/.*: //')"

adb install -r "${APK_PATH}"
bash scripts/ci/timing.sh mark "adb install"

# CI-only emulator setup, never app behaviour: the pseudo-locale is the emulator's SYSTEM locale.
# The protected flow starts with launchApp clearState, and clearing app data also clears a per-app
# locale (CI run 50491455295: the app showed English). A system property survives the data clear.
# Needs adb root, which google_apis images allow and google_apis_playstore images do not.
# A fresh AVD leaves the property empty; setting it back to empty does not revert the locale, so
# restore to en-US in that case.
original_locale="$(adb shell getprop persist.sys.locale | tr -d '\r')"
original_locale="${original_locale:-en-US}"

wait_until_ready() {
  # sys.boot_completed stays 1 across a zygote restart, so wait for the launcher to hold focus.
  for _ in $(seq 1 90); do
    if adb shell dumpsys window 2> /dev/null | grep -E 'mCurrentFocus=.*[Ll]auncher' > /dev/null; then
      adb shell input keyevent 82 > /dev/null 2>&1 || true # dismiss a keyguard if one shows
      return 0
    fi
    sleep 2
  done
  echo "emulator not ready after the restart (no launcher focus in 180 s)"
  return 1
}

set_system_locale() { # $1: a locale tag, or "" to unset
  adb root > /dev/null
  adb wait-for-device
  adb shell setprop persist.sys.locale "$1"
  adb shell setprop ctl.restart zygote
  sleep 5
  wait_until_ready
  # Check the locale the framework applied, not only the property.
  local want="${1:-en-US}" got
  # `am get-config` prints the configuration as dash-separated qualifiers, e.g. "...-en-rXA-ldltr-...".
  got="$(adb shell am get-config 2> /dev/null | tr -d '\r' | grep -m1 -oE '(^|[-: ])[a-z]{2}-r[A-Z]{2}($|-)' | grep -oE '[a-z]{2}-r[A-Z]{2}' || true)"
  echo "system locale: property=$(adb shell getprop persist.sys.locale | tr -d '\r') configuration=${got:-not reported}"
  if [ -n "$got" ] && [ "$got" != "${want%%-*}-r${want##*-}" ]; then
    echo "the locale ${want} did not take effect"
    return 1
  fi
}

restore_state() {
  adb shell cmd uimode night no > /dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  if [ "$(adb shell getprop persist.sys.locale | tr -d '\r')" != "${original_locale}" ]; then
    set_system_locale "${original_locale}" > /dev/null 2>&1 || true
  fi
}
trap restore_state EXIT

run_flow() {
  local name="$1"
  timeout 120 maestro test \
    --format junit \
    --output "${MAESTRO_OUT}/${name}.xml" \
    --debug-output "${MAESTRO_OUT}/${name}-debug" \
    "${FLOW_DIR}/${name}.yaml"
  bash scripts/ci/timing.sh mark "flow ${name}"
}

# A fresh AVD starts in English (en-US).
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
  set_system_locale "${original_locale}"
  relaunch; shoot "en-light"
  adb shell cmd uimode night yes; relaunch; shoot "en-dark"
  adb shell settings put system font_scale 2.0; relaunch; shoot "en-dark-font-200"
  adb shell cmd uimode night no; relaunch; shoot "en-light-font-200"
} || true
bash scripts/ci/timing.sh mark "design screenshots"
