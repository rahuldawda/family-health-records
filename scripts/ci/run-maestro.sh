#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job).
# Needs on the environment: APK_PATH, MAESTRO_OUT. Maestro and adb are on PATH.
# Slice 2 flows also need: STANDIN_URL (the stand-in as the runner sees it), SUPABASE_DB_URL, INVITE_ORIGIN, psql, and the
# local backend, stand-in and E2E APK that the `android` job starts (docs/CI.md). RUN_NIGHTLY=1 adds the 5-minute lock flow.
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

system_server_pid() { adb shell pidof system_server 2> /dev/null | tr -d '\r' || true; }

wait_until_ready() { # $1: the system_server pid from before the restart
  # sys.boot_completed stays 1 across a zygote restart and the old launcher focus can linger, so wait
  # for a NEW system_server first, then for the launcher to hold focus.
  local old="$1" pid=""
  for _ in $(seq 1 90); do
    pid="$(system_server_pid)"
    if [ -n "$pid" ] && [ "$pid" != "$old" ] \
      && [ "$(adb shell getprop init.svc.bootanim 2> /dev/null | tr -d '\r')" = "stopped" ] \
      && adb shell pm path "${APP_ID}" > /dev/null 2>&1 \
      && adb shell dumpsys window 2> /dev/null | grep -E 'mCurrentFocus=.*[Ll]auncher' > /dev/null; then
      adb shell input keyevent 82 > /dev/null 2>&1 || true # dismiss a keyguard if one shows
      # Settle time for Maestro's on-device driver, which talks to services that come up just after
      # the launcher: without it the next flow died with "Unknown error" in 3 s (run 50501125931).
      sleep 10
      return 0
    fi
    sleep 2
  done
  echo "emulator not ready after the restart (no new system_server with launcher focus in 180 s)"
  return 1
}

current_locale() { # the locale the framework applied, as "en-rXA"
  adb shell am get-config 2> /dev/null | tr -d '\r' | grep -m1 -oE '(^|[-: ])[a-z]{2}-r[A-Z]{2}($|-)' | grep -oE '[a-z]{2}-r[A-Z]{2}' || true
}

set_system_locale() { # $1: a locale tag such as en-XA or en-US
  local want="$1" got="" attempt
  adb root > /dev/null
  adb wait-for-device
  for attempt in 1 2; do
    local before; before="$(system_server_pid)"
    adb shell setprop persist.sys.locale "$want"
    adb shell setprop ctl.restart zygote
    wait_until_ready "$before"
    got="$(current_locale)"
    echo "system locale (attempt ${attempt}): property=$(adb shell getprop persist.sys.locale | tr -d '\r') configuration=${got:-not reported}"
    [ "$got" = "${want%%-*}-r${want##*-}" ] && return 0
  done
  echo "the locale ${want} did not take effect"
  return 1
}

restore_state() {
  adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
  adb shell cmd uimode night no > /dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  if [ "$(adb shell getprop persist.sys.locale | tr -d '\r')" != "${original_locale}" ]; then
    set_system_locale "${original_locale}" > /dev/null 2>&1 || true
  fi
}
trap restore_state EXIT

run_flow() { # $1: flow name, then any extra maestro arguments (for example -e INVITE_LINK=...)
  local name="$1"; shift
  timeout "${FLOW_TIMEOUT:-120}" maestro test \
    --format junit \
    --output "${MAESTRO_OUT}/${name}.xml" \
    --debug-output "${MAESTRO_OUT}/${name}-debug" \
    "$@" \
    "${FLOW_DIR}/${name}.yaml"
  bash scripts/ci/timing.sh mark "flow ${name}"
}

# A fresh AVD starts in English (en-US).
run_flow "STORY-095-api36-smoke"

# ---- Slice 2 flows (SLICE2_ACCEPTANCE.md section 7). They run against the local Supabase stack and the stand-in provider on
# the host (the emulator reaches both at 10.0.2.2); the APK is the E2E build. Order matters because the database is shared:
# STORY-091 first (it ends with nothing stored), then STORY-067 (resets the data and creates member "sister" through the real
# join), then the flows that need "sister" to exist.
set_identity() { curl -fsS -X POST "${STANDIN_URL}/__identity" -d "{\"name\":\"$1\"}" > /dev/null; }
seed_invites() { # exports INVITE_LINK and USED_INVITE_LINK; the script prints nothing else on stdout
  local k v
  while IFS='=' read -r k v; do
    case "$k" in INVITE_LINK | USED_INVITE_LINK) export "$k=$v" ;; esac
  done < <(node scripts/ci/maestro-seed.ts seed)
  [ -n "${INVITE_LINK:-}" ] && [ -n "${USED_INVITE_LINK:-}" ]
}
export FLOW_TIMEOUT=240

seed_invites
set_identity sister
run_flow "STORY-091-consent" -e "INVITE_LINK=${INVITE_LINK}"
bash scripts/ci/assert-no-rows.sh sister@example.test
bash scripts/ci/timing.sh mark "assert-no-rows after STORY-091"

seed_invites
set_identity sister
run_flow "STORY-067-accept-invite" -e "INVITE_LINK=${INVITE_LINK}" -e "USED_INVITE_LINK=${USED_INVITE_LINK}"

run_flow "STORY-085-google-signin"

# The lock flows need a device credential: PIN 1234, removed again by restore_state.
adb shell locksettings set-pin 1234
run_flow "STORY-078-app-lock"
if [ "${RUN_NIGHTLY:-}" = "1" ]; then
  FLOW_TIMEOUT=420 run_flow "STORY-078-lock-after-5-min"
fi
adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
export FLOW_TIMEOUT=120

# QUARANTINED (issue #3, qa-lead approved): the mid-run zygote restart that switches the system locale
# is flaky (runs 50501125931 and 50503191241), so the pseudo-locale flow still runs on every PR but does
# not block the `android` check. Its result goes to the job summary. Web en-XA coverage stays blocking
# (web-e2e). The fix (a second emulator boot with -change-locale, no restart) un-quarantines it after
# 10 clean runs.
# Run once, never retried (TEST_STRATEGY §14). HARNESS = the emulator was not ready or Maestro failed
# before any assertion; FLOW = the app ran and an assertion failed, a real regression signal (a visible
# warning; open an issue for each one). The quarantine expires when the issue #3 fix lands, and no later
# than the start of slice 2. Releases still need a green run (RELEASE_GATES).
quarantine_result="FAIL (HARNESS)"
if set_system_locale en-XA; then
  bash scripts/ci/timing.sh mark "system locale en-XA (zygote restart)"
  if run_flow "STORY-093-pseudo-locale"; then
    quarantine_result="PASS"
  elif grep -q "Assertion" "${MAESTRO_OUT}/STORY-093-pseudo-locale.xml" 2> /dev/null; then
    quarantine_result="FAIL (FLOW)"
    echo "::warning title=Pseudo-locale assertion failed::STORY-093 on Android failed an assertion (not the harness). Open an issue (see issue #3)."
  fi
fi
echo "QUARANTINED (issue #3): ${quarantine_result}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf '\n**QUARANTINED (issue #3):** STORY-093 pseudo-locale en-XA on Android: %s\n' "${quarantine_result}" >> "${GITHUB_STEP_SUMMARY}"
fi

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
shoot "en-XA-light"
# The English shots are taken only if the device really is back in English; otherwise they are skipped,
# so no file is ever labelled English when it is not.
if set_system_locale "${original_locale}"; then
  {
    relaunch; shoot "en-light"
    adb shell cmd uimode night yes; relaunch; shoot "en-dark"
    adb shell settings put system font_scale 2.0; relaunch; shoot "en-dark-font-200"
    adb shell cmd uimode night no; relaunch; shoot "en-light-font-200"
  } || true
else
  echo "English screenshots skipped: the locale reset did not take effect"
fi
bash scripts/ci/timing.sh mark "design screenshots"
