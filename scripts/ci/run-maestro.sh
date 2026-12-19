#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job).
# Usage: run-maestro.sh english | pseudo. Needs on the environment: APK_PATH, MAESTRO_OUT.
# Maestro and adb are on PATH.
# Two emulator boots (issue #3: the mid-run zygote restart and its home-made readiness probe were flaky):
#   english: the AVD snapshot boot, English system locale: STORY-095 smoke, then design screenshots.
#   pseudo:  a second boot (snapshot load is fine; the workflow passes -no-snapshot-save so the en-XA
#            state never reaches a snapshot). The script sets persist.sys.locale=en-XA as root, does a FULL
#            `adb reboot`, waits for sys.boot_completed=1, then checks the applied locale. `-prop` cannot
#            set it: CI run 50527547723 showed "only 'qemu.*' properties are supported".
# The system locale, not a per-app locale: the protected flow starts with launchApp clearState, which
# also clears a per-app locale (CI run 50491455295: the app showed English).
set -euo pipefail

MODE="${1:?usage: run-maestro.sh english|pseudo}"
APP_ID="dev.fhr.app" # placeholder package name until OD-022
FLOW_DIR="e2e/mobile"

bash scripts/ci/timing.sh mark "emulator booted, ${MODE} (since the previous mark)"

mkdir -p "${MAESTRO_OUT}/screens"
adb shell getprop ro.build.version.sdk | tr -d '\r' | sed 's/^/emulator API level: /'
echo "screen: $(adb shell wm size | tr -d '\r' | sed 's/.*: //'), density $(adb shell wm density | tr -d '\r' | sed 's/.*: //')"

# A reinstall is needed on the second boot: the first boot saved no snapshot, so this one starts without the APK.
adb install -r "${APK_PATH}"
bash scripts/ci/timing.sh mark "adb install (${MODE})"

current_locale() { # the locale the framework applied, as "en-rXA"
  adb shell am get-config 2> /dev/null | tr -d '\r' | grep -m1 -oE '(^|[-: ])[a-z]{2}-r[A-Z]{2}($|-)' | grep -oE '[a-z]{2}-r[A-Z]{2}' || true
}

restore_state() {
  adb shell cmd uimode night no > /dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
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

shoot() {
  sleep 3
  adb exec-out screencap -p > "${MAESTRO_OUT}/screens/$1.png" || true
}
relaunch() {
  adb shell am force-stop "${APP_ID}" || true
  adb shell monkey -p "${APP_ID}" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1 || true
}

if [ "${MODE}" = "english" ]; then
  # The AVD starts in English (en-US). A failure here fails the job (this is the blocking flow).
  run_flow "STORY-095-api36-smoke" # blocking: a failure exits the script here
  # Design evidence, not a test: screenshots of the synthetic home screen for the design review
  # (light, dark, 200% font). They hold no data. Failures here never fail the job. They are taken only
  # if the device really is in English, so no file is ever labelled English when it is not.
  en_locale="$(current_locale)"
  if [ "${en_locale}" = "en-rUS" ] \
    || { [ -z "${en_locale}" ] && [[ "$(adb shell getprop ro.product.locale | tr -d '\r')" == en-US* ]]; }; then
    {
      relaunch; shoot "en-light"
      adb shell cmd uimode night yes; relaunch; shoot "en-dark"
      adb shell settings put system font_scale 2.0; relaunch; shoot "en-dark-font-200"
      adb shell cmd uimode night no; relaunch; shoot "en-light-font-200"
    } || true
  else
    echo "::warning title=English screenshots skipped::the device locale is '${en_locale:-not reported}', not en-US."
  fi
  bash scripts/ci/timing.sh mark "design screenshots"
  exit 0
fi

# MODE=pseudo. QUARANTINED (issue #3, qa-lead approved): the flow still runs on every PR but does not
# block the `android` check (the workflow step has continue-on-error, and this script exits 0 on every
# path below). Its result goes to the job summary. Web en-XA coverage stays blocking (web-e2e).
# Un-quarantine after 10 clean runs with qa-lead approval. Run once, never retried (TEST_STRATEGY 14).
# HARNESS = the locale did not apply or Maestro failed before any assertion; FLOW = the app ran and an
# assertion failed, a real regression signal (a visible warning; open an issue for each one).
quarantine_result="FAIL (HARNESS)"
want="en-rXA"
reboot_ok=0
adb root > /dev/null 2>&1 || true
adb wait-for-device
adb shell setprop persist.sys.locale en-XA
echo "persist.sys.locale set to: $(adb shell getprop persist.sys.locale | tr -d '\r'); rebooting"
adb reboot
bash scripts/ci/timing.sh mark "setprop and adb reboot issued"
sleep 5 # let the device drop off adb so wait-for-device really waits for the new boot
adb wait-for-device
for _ in $(seq 1 90); do # about 180 s
  if [ "$(adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = "1" ]; then reboot_ok=1; break; fi
  sleep 2
done
bash scripts/ci/timing.sh mark "reboot to sys.boot_completed (reboot_ok=${reboot_ok})"
got=""
if [ "${reboot_ok}" = "1" ]; then
  got="$(current_locale)"
fi
echo "system locale after reboot: persist.sys.locale=$(adb shell getprop persist.sys.locale 2> /dev/null | tr -d '\r') ro.product.locale=$(adb shell getprop ro.product.locale 2> /dev/null | tr -d '\r') configuration=${got:-not reported}"
if [ "${reboot_ok}" != "1" ]; then
  quarantine_result="FAIL (HARNESS): no sys.boot_completed within 180 s after adb reboot"
  echo "::warning title=Pseudo-locale reboot did not complete::no sys.boot_completed=1 within 180 s after adb reboot."
elif [ "${got}" != "${want}" ]; then
  quarantine_result="FAIL (HARNESS): locale not applied after reboot (got ${got:-nothing reported})"
  echo "::warning title=Pseudo-locale not applied after reboot::expected ${want}, got ${got:-nothing reported}."
else
  adb shell input keyevent 82 > /dev/null 2>&1 || true # dismiss a keyguard if one shows
  sleep 10 # settle time for Maestro's on-device driver (run 50501125931 died in 3 s without it)
  if run_flow "STORY-093-pseudo-locale"; then
    quarantine_result="PASS"
  elif grep -q "Assertion" "${MAESTRO_OUT}/STORY-093-pseudo-locale.xml" 2> /dev/null; then
    quarantine_result="FAIL (FLOW)"
    echo "::warning title=Pseudo-locale assertion failed::STORY-093 on Android failed an assertion (not the harness). Open an issue (see issue #3)."
  fi
  shoot "en-XA-light"
fi
echo "QUARANTINED (issue #3): ${quarantine_result}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf '\n**QUARANTINED (issue #3):** STORY-093 pseudo-locale en-XA on Android: %s\n' "${quarantine_result}" >> "${GITHUB_STEP_SUMMARY}"
fi
exit 0
