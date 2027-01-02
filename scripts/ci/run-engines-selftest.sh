#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job), S5-A5 gate 3. Needs on the environment: APK_PATH, ENGINES_REPORT (where to put the report).
# Installs the E2E APK, runs the Maestro flow e2e/mobile/STORY-006-android-engines.yaml (it only starts the app and opens the CI-only self-test link),
# waits over adb for the finished report (engines-wait.sh: the driver is not used while the test runs), then pulls files/engines-report.json from the app's folder. The report is checked afterwards by scripts/ci/check-engines-report.mjs. The fixtures are inside the E2E build (the flow starts with clearState, which would remove pushed files).
# UNVERIFIED: `adb root` works on this emulator image (google_apis, not a Play image). If it does not, the pull fails and so does this step: no report, no pass.
set -euo pipefail

APP_ID="dev.fhr.app"
: "${APK_PATH:?}" "${ENGINES_REPORT:?}"
mkdir -p "$(dirname "${ENGINES_REPORT}")"

adb install -r "${APK_PATH}"
# The report is in the app's private folder. Root is taken before the flow and the log streams, because `adb root` restarts adbd: the device is "not found" for a few seconds (run 50737840485), so wait until a root shell answers.
adb root || true
rooted=0
for _ in $(seq 1 30); do
  if [ "$(adb shell id -u 2> /dev/null | tr -d '\r')" = "0" ]; then rooted=1; break; fi
  sleep 2
done
[ "${rooted}" = "1" ] || { echo "::error::no root shell on the emulator after adb root"; exit 1; }
# A report left from before could not be told from this run's.
adb shell rm -f "/data/data/${APP_ID}/files/engines-report.json"

# Maestro's own polling fills the log buffer within minutes, so the lines that matter (the link, the app's JavaScript log, a crash) are copied out as they happen.
LIVE_LOG="${RUNNER_TEMP:-/tmp}/engines-selftest-logcat.txt"
adb logcat -c || true
# What ended the driver, and the memory meanwhile (the filter below drops those lines).
source "$(dirname "${BASH_SOURCE[0]}")/engines-diagnostics.sh"
WATCH_PID=""
trap 'diag_stop; [ -z "${WATCH_PID}" ] || kill "${WATCH_PID}" 2> /dev/null || true' EXIT
diag_start
( adb logcat -v time 2>&1 | tr -d '\r' | grep --line-buffered -v "Maestro" | grep --line-buffered -E "fhr-e2e|engines-selftest|link_received|ReactNativeJS|FhrPdf|AndroidRuntime|FATAL|Hermes|ActivityTaskManager|ActivityRecord|ActivityManager.*dev.fhr|dev.fhr" > "${LIVE_LOG}" ) &
LOGCAT_PID=$!
# STORY-126: what the app cannot see itself, the process of its isolated service while a picture is worked on and after Cancel. It writes only during the picture stages.
WATCH_LOG="$(dirname "${ENGINES_REPORT}")/picture-process.txt"
adb push scripts/ci/watch-picture-process.sh /data/local/tmp/fhr-watch.sh
adb shell sh /data/local/tmp/fhr-watch.sh "${APP_ID}" > "${WATCH_LOG}" 2>&1 < /dev/null &
WATCH_PID=$!
JUNIT="${MAESTRO_OUT:-${RUNNER_TEMP:-/tmp}}/engines-selftest.xml"
rc=0
# The Maestro driver sometimes fails to start within seconds ("Unknown error" after 2 s, run 50746399863; scripts/ci/run-maestro.sh warms it up for the same reason). A flow that ends with that message
# never reached the app, so it is started once more after a warm-up; any other failure is a real result and is not repeated.
DEBUG_DIR="${MAESTRO_OUT:-${RUNNER_TEMP:-/tmp}}/engines-debug"
attempt=0
run_flow() {
  local marker rc=0
  attempt=$((attempt + 1))
  marker="$(mktemp)"
  diag_state "${attempt}"
  timeout 900 maestro test --format junit --output "${JUNIT}" --debug-output "${DEBUG_DIR}" e2e/mobile/STORY-006-android-engines.yaml || rc=$?
  [ "${rc}" -eq 0 ] || diag_attempt "${attempt}" "${marker}" "${DEBUG_DIR}"
  return "${rc}"
}
started=${SECONDS}
run_flow || rc=$?
if [ "${rc}" -ne 0 ] && grep -q "Unknown error" "${JUNIT}" 2> /dev/null; then
  echo "the flow failed with Maestro's \"Unknown error\" (the driver, not the app; the time includes the driver start, so it is not measured by the wall clock): warming up the Maestro driver and trying once more"
  echo "::warning title=Engine self-test started twice::the first attempt ended with Maestro's Unknown error"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '\n**The engine self-test failed at its first attempt (Maestro "Unknown error") and was started again. Not a clean run.**\n' >> "${GITHUB_STEP_SUMMARY}"; fi
  sleep 5; timeout 60 maestro hierarchy > /dev/null 2>&1 || true; sleep 5
  rc=0; run_flow || rc=$?
fi
if [ "${rc}" -eq 0 ]; then
  source "$(dirname "${BASH_SOURCE[0]}")/engines-wait.sh"
  engines_wait "${APP_ID}" 600 || rc=$?
fi
if [ "${rc}" -ne 0 ]; then
  # Synthetic files only, no real data: say why the flow failed (what Maestro reports, whether the link resolves, what the app logged as fatal).
  echo "--- maestro junit"; head -c 4000 "${JUNIT}" 2> /dev/null || true
  echo "--- which activity the self-test link resolves to"
  adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "fhr-e2e://engines-selftest" 2>&1 | tr -d '\r' || true
  echo "--- last stage the self-test reached (files/engines-report.json while it runs)"; adb shell cat "/data/data/${APP_ID}/files/engines-report.json" 2>&1 | head -c 1500 || true; echo
  diag_report
  echo "--- the service's process during the picture stages (last 20 looks)"; tail -20 "${WATCH_LOG}" 2> /dev/null | cut -c1-300 || true
  echo "--- is the app running, and what is on the screen (ids and texts of the view hierarchy)"
  adb shell pidof "${APP_ID}" 2>&1 | tr -d '\r' || true
  adb shell uiautomator dump /sdcard/fhr-ui.xml > /dev/null 2>&1 || true
  adb shell cat /sdcard/fhr-ui.xml 2>/dev/null | grep -o 'resource-id="[^"]*"\|text="[^"]*"\|package="[^"]*"' | sort -u | head -40 || true
  echo "--- crash buffer"; adb logcat -d -b crash -t 80 2>&1 | tr -d '\r' | cut -c1-300 || true
  echo "--- what the app, the link and the system logged while the flow ran (first 80 and last 40 lines)"; sleep 1; head -80 "${LIVE_LOG}" | cut -c1-260; echo "..."; tail -40 "${LIVE_LOG}" | cut -c1-260
  exit "${rc}"
fi

kill "${LOGCAT_PID}" "${WATCH_PID}" 2> /dev/null || true
adb pull "/data/data/${APP_ID}/files/engines-report.json" "${ENGINES_REPORT}"
test -s "${ENGINES_REPORT}"
echo "engines report pulled: $(wc -c < "${ENGINES_REPORT}") bytes"
# Codes, fixture names and numbers only (no text of any file); printed so the numbers are readable in the log without downloading the artefact.
echo "--- engines-report.json"; cat "${ENGINES_REPORT}"; echo
# STORY-126: what the watcher saw goes into the report. Without it the gate fails (check-pictures.mjs).
node scripts/ci/picture-processes.mjs --log "${WATCH_LOG}" --report "${ENGINES_REPORT}"
