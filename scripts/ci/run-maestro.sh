#!/usr/bin/env bash
# Runs inside android-emulator-runner once the emulator has booted (the `android` CI job).
# Usage: run-maestro.sh english | pseudo. Needs on the environment: APK_PATH, MAESTRO_OUT. English boot: ANDROID_PART (a part of scripts/ci/android-parts.sh) or ANDROID_GROUPS.
# Maestro and adb are on PATH. The slice 2 flows (english boot) also need: STANDIN_URL (the stand-in as the runner sees it),
# SUPABASE_DB_URL, INVITE_ORIGIN, psql, and the local backend, stand-in and E2E APK that the `android` job starts (docs/CI.md).
# The backend and the stand-in stay up for the pseudo boot too: its flow signs in as member "sister", who the english boot created.
# RUN_NIGHTLY=1 adds the 5-minute lock flow and six of the eight slice 3 flows (the two STORY-100 flows always run).
# Two emulator boots (issue #3: the mid-run zygote restart and its home-made readiness probe were flaky):
#   english: the AVD snapshot boot, English system locale: STORY-095 smoke, then design screenshots.
#   pseudo:  a second boot (snapshot load is fine; the workflow passes -no-snapshot-save so the en-XA
#            state never reaches a snapshot). The script sets persist.sys.locale=en-XA as root, does a FULL
#            `adb reboot`, waits for sys.boot_completed=1, then checks the applied locale. `-prop` cannot
#            set it: CI run 50527547723 showed "only 'qemu.*' properties are supported".
# The system locale, not a per-app locale: the protected flow starts with launchApp clearState, which
# also clears a per-app locale (CI run 50491455295: the app showed English).
set -euo pipefail

# The seeds and drivers below empty the family tables: refuse a database or API that is not on this computer (docs/CI.md, "Local databases only").
node e2e/support/local-only.ts

MODE="${1:?usage: run-maestro.sh english|pseudo}"
APP_ID="dev.fhr.app" # placeholder package name until OD-022
FLOW_DIR="e2e/mobile"

# Every adb call of this harness and of the driver scripts it starts has a time limit, and a device that stops answering fails the later calls at once, so a failed
# flow ends the step with its diagnostics in seconds, not at the 40-minute action limit (PR #94, job 157556336901; docs/CI.md, "A failed flow must fail fast").
# shellcheck source=scripts/ci/adb-bounded.sh
. scripts/ci/adb-bounded.sh
install_bounded_adb

bash scripts/ci/timing.sh mark "emulator booted, ${MODE} (since the previous mark)"

mkdir -p "${MAESTRO_OUT}/screens"
adb shell getprop ro.build.version.sdk | tr -d '\r' | sed 's/^/emulator API level: /'
echo "screen: $(adb shell wm size | tr -d '\r' | sed 's/.*: //'), density $(adb shell wm density | tr -d '\r' | sed 's/.*: //')"

# A reinstall is needed on the second boot: the first boot saved no snapshot, so this one starts without the APK.
adb install -r "${APK_PATH}"
bash scripts/ci/timing.sh mark "adb install (${MODE})"

# The invite flows open http://10.0.2.2:4173/join#t=... with openLink. Android 12 and later send an unverified http link to the browser
# (Chrome's first-run screen showed up in run 50541204803's failure) unless the user has selected the app for that host, so try to select it.
# Runs once per boot, right after the install, so the pseudo boot (which reinstalls) gets it too. Nothing in the output is secret.
# UNVERIFIED: that a bare IP host is accepted. This step only tries and REPORTS: Chrome is never disabled (that made runs worse), and which
# activity the link resolves to is printed so the next failure shows what happened. See the report in the PR for the hostname alternative.
INVITE_PROBE_URL="${INVITE_ORIGIN:-http://10.0.2.2:4173}/join#t=probe"
select_app_links() {
  adb shell pm set-app-links-user-selection --user 0 --package "${APP_ID}" true 10.0.2.2 2>&1 | tr -d '\r' || true
  echo "--- pm get-app-links ${APP_ID}"
  local links
  links="$(adb shell pm get-app-links "${APP_ID}" 2>&1 | tr -d '\r' || true)"
  echo "${links}"
  if ! grep -q "10.0.2.2" <<< "${links}"; then
    echo "10.0.2.2 is not listed for ${APP_ID}: trying pm set-app-links (verified state)"
    adb shell pm set-app-links --package "${APP_ID}" 2 10.0.2.2 2>&1 | tr -d '\r' || true
    adb shell pm get-app-links "${APP_ID}" 2>&1 | tr -d '\r' || true
  fi
  echo "--- which activity an http invite link resolves to"
  local resolved
  resolved="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "${INVITE_PROBE_URL}" 2>&1 | tr -d '\r' || true)"
  echo "${resolved}"
  # Expected: Android's chooser (ResolverActivity, 10.0.2.2 cannot be selected as an app link) or the app itself. Anything else, for
  # example Chrome, means the invite flows would open in a browser: stop here with the result instead of failing later in a flow.
  if ! grep -qE 'ResolverActivity|dev\.fhr\.app/(\.|dev\.fhr\.app\.)?MainActivity' <<< "${resolved}"; then
    echo "::error title=Invite link resolves to an unexpected activity::the probe link resolved to: ${resolved}"
    exit 1
  fi
  echo "--- every activity that matches it"
  adb shell cmd package query-activities --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "${INVITE_PROBE_URL}" 2>&1 | tr -d '\r' || true
}
select_app_links

# Maestro driver warm-up (both boots). Three runs in about 14 failed within 2 to 3 s with no maestro.log, no crash and the launcher in front,
# some with "adb: device offline": the on-device driver never started. Start it once, harmlessly, before the first real flow, after
# the device is online and has finished booting. This only warms up and REPORTS: a failure is a warning, never a job failure.
# It asks again until the driver answers, for up to WARM_UP_FOR seconds: job 162341141361 asked twice in 9 s, had no answer, spent the flow's one retry at once on a
# driver that was not there ("Device server died" after 141 ms), and the driver answered 9 s later.
warm_up_driver() { # $1: "stay" before the retry of a flow that goes on from an open screen: nothing is opened and Home is not pressed
  local t0=$SECONDS up=0
  adb wait-for-device
  for _ in $(seq 1 60); do
    if [ "$(adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = "1" ]; then up=1; break; fi
    sleep 2
  done
  [ "${up}" = "1" ] || echo "::warning title=Maestro warm-up::sys.boot_completed was not 1 after 120 s; trying the warm-up anyway"
  # `maestro hierarchy` may not exist or may fail: a one-step flow that only opens the Settings app does the same job.
  local flow="${RUNNER_TEMP:-/tmp}/maestro-warmup.yaml" asked=0 how="" t1=$SECONDS
  printf 'appId: com.android.settings\n---\n- launchApp\n' > "${flow}"
  while :; do
    asked=$((asked + 1))
    if timeout 60 maestro hierarchy > /dev/null 2>&1; then how="maestro hierarchy"; break; fi
    if [ "${1:-}" != stay ] && timeout 60 maestro test "${flow}" > /dev/null 2>&1; then how="inline flow"; break; fi
    [ "$((SECONDS - t1))" -lt "${WARM_UP_FOR:-150}" ] || break
    sleep 5
  done
  rm -f "${flow}"
  if [ -n "${how}" ]; then
    echo "Maestro driver warm-up: ${how} ok in $((SECONDS - t0)) s (round ${asked})"
  else
    echo "::warning title=Maestro warm-up failed::neither maestro hierarchy nor a one-step flow worked in ${asked} rounds (${MODE} boot, $((SECONDS - t0)) s)."
  fi
  [ "${1:-}" = stay ] || adb shell input keyevent 3 > /dev/null 2>&1 || true # back to the launcher, so the first flow starts from a known screen
  bash scripts/ci/timing.sh mark "maestro driver warm-up (${MODE}, $((SECONDS - t0)) s)"
}
warm_up_driver

current_locale() { # the locale the framework applied, as "en-rXA"
  adb shell am get-config 2> /dev/null | tr -d '\r' | grep -m1 -oE '(^|[-: ])[a-z]{2}-r[A-Z]{2}($|-)' | grep -oE '[a-z]{2}-r[A-Z]{2}' || true
}

restore_state() {
  adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
  adb shell cmd uimode night no > /dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
  adb shell wm size reset > /dev/null 2>&1 || true
  adb shell wm density reset > /dev/null 2>&1 || true
}
trap restore_state EXIT

# Redacts what an invite link or a person could leave in a diagnostic line: the token form our links use (#t=<43 base64url characters>, and any
# t= value of 20 or more), any other run of 40 or more base64url characters, and anything shaped like an email address.
redact_link_line() {
  sed -E 's/t=[A-Za-z0-9_-]{20,}/t=<redacted>/g; s/[A-Za-z0-9_-]{40,}/<redacted>/g; s/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/<email>/g'
}

# On a failed flow, show why the screen was empty or wrong: crashes, JS and native errors, and the foreground activity. The app only holds
# synthetic test data in CI; lines with a JWT (eyJ) or a Bearer header are still dropped, so no token reaches the log. Never fails the script.
dump_diagnostics() { # $1: flow name
  {
    echo "::group::diagnostics after a failed flow: $1"
    echo "--- crash buffer (adb logcat -b crash), last 80 lines"
    adb logcat -d -b crash 2> /dev/null | grep -v -E 'eyJ|Bearer' | tail -n 80
    echo "--- AndroidRuntime:E ReactNativeJS:E ReactNative:E expo:E, last 80 lines"
    adb logcat -d -s AndroidRuntime:E ReactNativeJS:E ReactNative:E expo:E 2> /dev/null | grep -v -E 'eyJ|Bearer' | tail -n 80
    echo "--- foreground activity"
    adb shell dumpsys activity activities 2> /dev/null | grep -E 'mResumedActivity|topResumedActivity' | head -n 5
    # Invite-link diagnostics (STORY-091 flake, run 50606328952). Every line goes through redact_link_line first.
    echo "--- link lines the E2E build logged (no token)"
    adb logcat -d -s ReactNativeJS:I 2> /dev/null | grep -E '"event":"(link_received|link_source_(event|native|initial)|link_boot_done|invite_preview)"' | redact_link_line | tail -n 20
    # The app's own log lines are a registered event, an error CODE and counts, nothing else (packages/core/src/logger.ts). They say WHY a screen shows a failure.
    echo "--- app log codes (event, errorCode and counts), last 30"
    adb logcat -d -s ReactNativeJS:I 2> /dev/null | grep -E '"event":"[a-z0-9_.]+"' | grep -v -E 'eyJ|Bearer' | redact_link_line | tail -n 30
    # STORY-087: after a failed export no file may be left in the picked folder (the screen says nothing was saved). Size and name only.
    echo "--- files in the export folders (bytes, name)"
    adb shell 'find /sdcard/Download/fhr-export-* -type f -exec stat -c "%s %n" {} + 2> /dev/null; true' | tr -d '\r'
    echo "--- how long the app took to start"
    adb logcat -d -s ActivityTaskManager:I 2> /dev/null | grep -E 'Displayed dev\.fhr\.app' | redact_link_line | tail -n 5
    echo "--- activity starts for the invite link"
    adb logcat -d -s ActivityTaskManager:I 2> /dev/null | grep -E 'START .*(10\.0\.2\.2|ResolverActivity)' | redact_link_line | tail -n 10
    echo "--- resumed activity and its intent"
    adb shell dumpsys activity activities 2> /dev/null | grep -E -A4 'mResumedActivity|topResumedActivity' | redact_link_line | head -n 20
    echo "--- JUnit <failure> element (message and type), redacted"
    if [ -r "${MAESTRO_OUT}/${1}.xml" ]; then
      tr '\r\n' '  ' < "${MAESTRO_OUT}/${1}.xml" | grep -oE '<failure[^>]*>' | head -n 3 | redact_link_line | grep -v -E 'eyJ|Bearer' | cut -c1-400
    else
      echo "(no JUnit file for this flow)"
    fi
    # A sign-in that fails on the server shows on screen like a network problem (run 50609486724): Auth's own log says why. Redacted like the
    # link lines (tokens, long ids, emails); JWT and Bearer lines are dropped.
    echo "--- Auth (GoTrue) log, last 40 lines, redacted"
    docker ps --format '{{.Names}}' 2> /dev/null | grep -E '^supabase_auth' | head -n 1 \
      | xargs -r -I{} docker logs --tail 40 {} 2>&1 | grep -v -E 'eyJ|Bearer' | redact_link_line | cut -c1-400
    # Maestro 2.14 leaves no maestro.log for a real failure, but --debug-output keeps commands-*.json: one entry per command with its status. Shows which
    # command failed and why (run 50737686595: STORY-096 failed at 7 s with an empty JUnit <failure>). Command kind, status and error text only, redacted.
    echo "--- Maestro commands and status (commands-*.json in the debug output)"
    # --debug-output keeps its files under <dir>/.maestro/tests/<timestamp>/ (run 50737686595's log shows that path), so a glob on <dir> directly found nothing.
    local cj
    cj="$(find "${MAESTRO_OUT}/${1}-debug" "${HOME}/.maestro/tests" -name 'commands-*.json' -printf '%T@ %p\n' 2> /dev/null | sort -rn | head -n 1 | cut -d' ' -f2-)"
    if [ -z "${cj}" ]; then
      echo "(no commands-*.json found under the debug output)"
    elif command -v jq > /dev/null 2>&1; then
      jq -r '.[] | "\(.metadata.status // "?") \((.command | keys[0]) // "?") \(.metadata.error.message // "" | .[0:200])"' "${cj}" 2> /dev/null \
        | redact_link_line | grep -v -E 'eyJ|Bearer' | tail -n 40
    else
      echo "(jq not available)"
    fi
    # 400, not 40: a scroll that fails after 13 swipes fills 40 lines with the swipes alone, and the steps that led there are lost (job 159271130782)
    echo "--- Maestro's own log, last 400 lines (cut at 600 characters)"
    local f
    f="$(find "${MAESTRO_OUT}/${1}-debug" "${HOME}/.maestro/tests" -name maestro.log -printf '%T@ %p\n' 2> /dev/null | sort -rn | head -n 1 | cut -d' ' -f2- || true)"
    if [ -n "${f}" ]; then tail -n 400 "${f}" | cut -c1-600 | tr -d '\r' | sed -E 's/t=[A-Za-z0-9_-]{20,}/t=<redacted>/g' | grep -v -E 'eyJ|Bearer'; else echo "(no maestro.log found)"; fi
    echo "--- screen contents (uiautomator): resource-id, bounds, text and spoken words (cut at 160) of each node, at most 60"
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || true
    adb shell cat /sdcard/ui.xml 2> /dev/null | tr -d '\r' | grep -o '<node [^>]*>' \
      | sed -E 's/.* text="([^"]*)".* resource-id="([^"]*)".* content-desc="([^"]{0,160})[^"]*".* bounds="([^"]*)".*/id=\2 bounds=\4 text=\1 said=\3/' | grep -E '^id=' | grep -v -E '^id= bounds=[][0-9,-]* text= said=$' \
      | grep -v -E 'eyJ|Bearer' | head -n 60
    # Where typed keys would go (job 159452516093: Maestro reported the typing done, the field stayed empty). Ids, classes and state names only, no text of any field.
    echo "input focus: $(adb shell dumpsys window 2> /dev/null | tr -d '\r' | grep -o -m 1 'mCurrentFocus=.*' | cut -c1-160); node: $(adb shell cat /sdcard/ui.xml 2> /dev/null | tr -d '\r' | grep -o '<node [^>]*focused="true"[^>]*>' | sed -E 's/.* resource-id="([^"]*)" class="([^"]*)".*/id=\1 class=\2/' | grep -E '^id=' | head -n 3 | paste -sd ';' -)"
    echo "keyboard: $({ adb shell dumpsys input_method; adb shell dumpsys activity top; } 2> /dev/null | tr -d '\r' | grep -o -E '(mCurFocusedWindow|mServedView|mInputShown|mInputStarted|mInputViewStarted|mServedInputConnection)=([A-Za-z0-9_.$]*\{[^}]*\}|[^ ,]*)' | sort -u | head -n 8 | cut -c1-120 | paste -sd ' ' -)"
    # Maestro reads the screen through its own driver, and it can miss a node that uiautomator lists (job 159271130782: the Calm footer and the summary). Ids and bounds only, no text.
    echo "--- screen contents as Maestro sees them (maestro hierarchy): resource-id and bounds, at most 200 lines"
    timeout 60 maestro hierarchy 2> /dev/null | tr -d '\r' | grep -E '"(resource-id|bounds)" *:' | grep -v -E '"resource-id" *: *""' | head -n 200
    # Maestro drops a node that lies wholly under another window, so list the windows and their frames (window titles are component names)
    echo "--- windows on screen (dumpsys window), at most 80 lines"
    adb shell dumpsys window windows 2> /dev/null | tr -d '\r' | grep -E 'Window #[0-9]+|mFrame=| frame=\[|isVisible|mViewVisibility' | cut -c1-200 | head -n 80
    echo "::endgroup::"
  } || true
}

# shellcheck source=scripts/ci/maestro-start-failure.sh
. scripts/ci/maestro-start-failure.sh
# shellcheck source=scripts/ci/s5a7-checks.sh
. scripts/ci/s5a7-checks.sh
# shellcheck source=scripts/ci/s5a8-checks.sh
. scripts/ci/s5a8-checks.sh
# shellcheck source=scripts/ci/s5a9-checks.sh
. scripts/ci/s5a9-checks.sh
# shellcheck source=scripts/ci/logcat-proof.sh
. scripts/ci/logcat-proof.sh
# shellcheck source=scripts/ci/android-parts.sh
. scripts/ci/android-parts.sh
# shellcheck source=scripts/ci/run-groups.sh
. scripts/ci/run-groups.sh
DRIVER_LOST_COUNT=0
# Before every flow attempt: the device must be in state "device". After a snapshot load the emulator's adbd can drop to "offline" a few seconds after
# the boot check and the warm-up passed (job 157362276136: warm-up ok at 04:45:40, first flow "device offline" at 04:46:05). `adb reconnect offline`
# re-attaches offline devices and does nothing otherwise; bounded to 30 s, then the flow runs anyway and fails or retries on its own terms.
ensure_device_online() {
  local i state
  for i in $(seq 1 15); do
    state="$(adb get-state 2> /dev/null | tr -d '\r' || true)"
    [ "${state}" = "device" ] && return 0
    [ "${i}" = "1" ] && echo "adb state is '${state:-none}' before a flow: reconnecting"
    adb reconnect offline > /dev/null 2>&1 || true
    sleep 2
  done
  echo "::warning title=adb device not online::adb get-state still '${state:-none}' after 30 s; recovering, then running the flow anyway"
  adb_recover "adb get-state '${state:-none}' before a flow"
  return 0
}
# Bounded recovery of an offline emulator (22 Dec 2026). Maestro got gRPC UNAVAILABLE because emulator-5554 went "device offline" during launchApp (PR #94 job
# 157685628273 at 13:53:54Z, PR #113 job 157709044459 at 14:29:00Z; in the second the one retry passed, in the first the retry ran too early). `adb reconnect offline`
# re-attaches an offline device, `wait-for-device` waits for it, and sys.boot_completed proves the system answers. Every step has a time limit (the adb shim in
# adb-bounded.sh also bounds each call), the whole recovery is at most about 2 min, and it never fails the job: the caller retries the flow once (or not at all).
# The ::warning titles are read by scripts/ci/flake-ledger.mjs, so a recovery shows in the ledger as infrastructure.
adb_recover() { # $1: why
  local t0=$SECONDS up=0 i
  timeout 20 adb reconnect offline > /dev/null 2>&1 || true
  timeout 20 adb reconnect > /dev/null 2>&1 || true
  timeout 60 adb wait-for-device > /dev/null 2>&1 || true
  for i in $(seq 1 20); do
    if [ "$(timeout 20 adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = "1" ]; then up=1; break; fi
    sleep 2
  done
  if [ "${up}" = "1" ]; then
    echo "::warning title=adb device recovered::${1} (${MODE} boot): reconnect and wait-for-device brought emulator-5554 back in $((SECONDS - t0)) s"
  else
    echo "::warning title=adb device not recovered::${1} (${MODE} boot): the device did not answer within $((SECONDS - t0)) s of reconnect and wait-for-device"
  fi
  return 0
}
# S5-B8 evidence for the design review: Home is FLAG_SECURE (no E2E build skips it, docs/CI.md), so there are no screenshots. After a STORY-028 flow the view hierarchy of the screen it
# ended on is dumped, reduced to the summary nodes (synthetic seed data only; email- or token-like text is dropped) and printed in dp with PASS/FAIL lines for the design checklist.
# Uploaded by ci.yml as the artifact summary-hierarchy-<mode>. Never fails the job: a missing dump is a warning.
summary_hierarchy() { # $1: mode (standard | standard-font200 | calm), $2: look (standard | calm)
  local dir="${MAESTRO_OUT}/summary-hierarchy/$1" raw dens size
  mkdir -p "${dir}"
  raw="$(mktemp)"
  if ! timeout 90 maestro hierarchy > "${raw}" 2> "${dir}/maestro-hierarchy.err"; then
    echo "::warning title=no hierarchy dump::maestro hierarchy failed for summary mode $1"; rm -f "${raw}"; return 0
  fi
  dens="$(adb shell wm density 2> /dev/null | grep -oE '[0-9]+' | tail -n 1)"
  size="$(adb shell wm size 2> /dev/null | grep -oE '[0-9]+x[0-9]+' | tail -n 1)"
  node scripts/ci/summary-hierarchy.mjs "${raw}" --json > "${dir}/summary-nodes.json" || true
  {
    echo "font_scale $(adb shell settings get system font_scale 2> /dev/null | tr -d '\r')"
    node scripts/ci/summary-hierarchy.mjs "${raw}" --density "${dens:-420}" --size "${size:-1080x2400}" --look "$2"
  } > "${dir}/summary-report.txt" || true
  rm -f "${raw}"
  echo "::group::summary hierarchy, mode $1"; cat "${dir}/summary-report.txt"; echo "::endgroup::"
}
# Job 164032255184 (31 Dec 2026): STORY-014-notices-error goes on from the screen the flow before it left open, and the warm-up before its one retry pressed Home: the retry waited 60 s in front of
# the launcher. For a flow that never opens the app itself (no launchApp or openLink, in its own file or in a subflow) the warm-up now leaves the app where it is: it is never sent to the background
# and never started, because an app that only catches up when it comes back would pass a retry it should fail (qa-lead). If the app is gone, the retry fails.
flow_opens_app() { # $1: a flow file
  local sub
  grep -qE '^[[:space:]]*- (launchApp|openLink)' "$1" && return 0
  while IFS= read -r sub; do
    if flow_opens_app "$(dirname "$1")/${sub}"; then return 0; fi
  done < <(sed -nE "s/^[[:space:]]*(- runFlow|(- )?file): *[\"']?([A-Za-z0-9_./-]+\.yaml)[\"']?[[:space:]]*(#.*)?\$/\\3/p" "$1")
  return 1
}
# Did the attempt do anything but look? Only these steps leave the app as it was; any other step that started (a tap, typing, a swipe, a step added to Maestro later) counts as acting.
flow_acted() { # $1: the attempt's maestro.log
  [ -n "$1" ] && [ -r "$1" ] || return 1
  [ "$(grep -E 'onCommandStart: ' "$1" | grep -cvE 'onCommandStart: (Define variables|Apply configuration|Assert that |Run flow when |Run [A-Za-z0-9_./-]+\.yaml )')" -gt 0 ] # counted, not grep -q: with pipefail a reader that stops early would turn a yes into a no
}
START_RETRIES="" # flows that were run a second time because Maestro never started (issue #3: such a run is not a clean run)
run_flow() { # $1: flow name, then any extra maestro arguments (for example -e INVITE_LINK=...)
  local name="$1"; shift
  local rc=0 attempt started attempt_marker mlog console console_fd tee_pid tries startup dbg="${MAESTRO_OUT}/${name}-debug"
  local goes_on=""
  if ! flow_opens_app "${FLOW_DIR}/${name}.yaml"; then goes_on=1; fi
  for attempt in 1 2; do
    rc=0
    ensure_device_online
    attempt_marker="$(mktemp)" # maestro.log files newer than this belong to this attempt (maestro_driver_lost)
    started=$SECONDS
    rm -f "${MAESTRO_OUT}/${name}.xml" # a stale file must not be read as this attempt's result
    # The console output is also kept, for maestro_driver_startup_failed. It still appears as it comes, and the exit code and the time limit are Maestro's own.
    console="$(mktemp)"
    exec {console_fd}> >(tee "${console}")
    tee_pid=$!
    timeout "${FLOW_TIMEOUT:-120}" maestro test \
      --format junit \
      --output "${MAESTRO_OUT}/${name}.xml" \
      --debug-output "${dbg}" \
      -e "STANDIN_URL=${STANDIN_URL:-}" \
      "$@" \
      "${FLOW_DIR}/${name}.yaml" >&"${console_fd}" 2>&1 || rc=$?
    exec {console_fd}>&-
    for tries in $(seq 1 50); do kill -0 "${tee_pid}" 2> /dev/null || break; sleep 0.1; done # at most 5 s: a process Maestro left behind may hold the pipe
    startup=0
    if maestro_driver_startup_failed "${MAESTRO_OUT}/${name}.xml" "${console}" "${rc}"; then startup=1; fi
    rm -f "${console}"
    [ "${rc}" -eq 0 ] && break
    # The resumed activity at the moment of the failure, before the diagnostics change anything: the start-retry rule uses it (a flow that failed
    # early with the launcher in front never launched the app, whatever message Maestro gave).
    [ "${rc}" -ne 124 ] || echo "::error title=Flow timed out::${name} (${MODE} boot) was still running after ${FLOW_TIMEOUT:-120} s and was killed (exit 124)"
    fg="$(adb shell dumpsys activity activities 2> /dev/null | grep -E 'topResumedActivity|mResumedActivity' | head -n 1 | tr -d '\r' || true)"
    # This attempt's own log, found before the diagnostics: they run "maestro hierarchy", whose newer maestro.log hid the lost connection, so
    # maestro_driver_lost never said yes (job 159411540487: UNAVAILABLE, "Command failed (tcp:42719): closed" after 172 ms, not retried).
    mlog="$(find "${dbg}" "${HOME}/.maestro/tests" -name maestro.log -newer "${attempt_marker}" -printf '%T@ %p\n' 2> /dev/null | sort -rn | head -n 1 | cut -d' ' -f2- || true)"
    rm -f "${attempt_marker}"
    # A flow that goes on from an open screen is only run again if it had not acted yet: a second run would start from what the first one left.
    if [ -n "${goes_on}" ] && flow_acted "${mlog}"; then
      dump_diagnostics "${name}"
      echo "${name} goes on from an open screen and had already acted on it: not run again"
      return "${rc}"
    fi
    dump_diagnostics "${name}"
    # Retry only a flow whose driver never started: the JUnit file is missing, or its <failure> has no message, and the flow ran under
    # 10 s (scripts/ci/maestro-start-failure.sh, self-test test-maestro-start-failure.sh). A flow that failed with a reason, for example
    # an assertion, is never retried (TEST_STRATEGY 14), so a real failure cannot be hidden by this. Unclear means no retry.
    if [ "${attempt}" = "1" ] && maestro_never_started "${MAESTRO_OUT}/${name}.xml" "$((SECONDS - started))" "${fg}"; then
      # One per-job budget for all three kinds of retry, so a sick device ends red. The title differs from the retry warnings: the ledger counts those as retries.
      if [ "${DRIVER_LOST_COUNT}" -ge "${MAESTRO_DRIVER_LOST_MAX:-3}" ]; then
        echo "::error title=Maestro driver retries used up::${name} (${MODE} boot): Maestro did not start; not retried, this job has used its ${MAESTRO_DRIVER_LOST_MAX:-3} driver retries"
        return "${rc}"
      fi
      DRIVER_LOST_COUNT=$((DRIVER_LOST_COUNT + 1))
      echo "::warning title=Maestro did not start::retrying ${name} once (${DRIVER_LOST_COUNT} of ${MAESTRO_DRIVER_LOST_MAX:-3} driver retries for this job)"
      START_RETRIES="${START_RETRIES} ${name}"
      echo "start-retry: ${name} (${MODE} boot)" >> "${MAESTRO_OUT}/start-retries.txt"
      if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
        printf '\n**Maestro did not start for %s (%s boot): retried once. Not a clean run for the issue #3 count.**\n' "${name}" "${MODE}" >> "${GITHUB_STEP_SUMMARY}"
      fi
      rm -rf "${dbg}"
      adb_recover "Maestro did not start for ${name}"
      [ -z "${RETRY_SEED:-}" ] || "${RETRY_SEED}"
      continue
    fi
    # Maestro gave up waiting for its own on-device driver: no flow step ran. Same bounds as a lost connection, and the same per-job budget.
    if [ "${attempt}" = "1" ] && [ "${startup}" = 1 ]; then
      if [ "${DRIVER_LOST_COUNT}" -lt "${MAESTRO_DRIVER_LOST_MAX:-3}" ]; then
        DRIVER_LOST_COUNT=$((DRIVER_LOST_COUNT + 1))
        echo "::warning title=Maestro driver did not start up::${name} (${MODE} boot): MaestroDriverStartupException and no flow result; restoring the device and retrying once (${DRIVER_LOST_COUNT} of ${MAESTRO_DRIVER_LOST_MAX:-3} driver retries for this job)"
        START_RETRIES="${START_RETRIES} ${name}"
        echo "driver-startup-retry: ${name} (${MODE} boot)" >> "${MAESTRO_OUT}/start-retries.txt"
        if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
          printf '\n**The Maestro driver did not start up for %s (%s boot): retried once. Not a clean run for the issue #3 count.**\n' "${name}" "${MODE}" >> "${GITHUB_STEP_SUMMARY}"
        fi
        rm -rf "${dbg}"
        adb_recover "Maestro driver did not start up for ${name}"
        warm_up_driver ${goes_on:+stay}
        [ -z "${RETRY_SEED:-}" ] || "${RETRY_SEED}"
        continue
      fi
      echo "::error title=Maestro driver retries used up::${name} (${MODE} boot): the Maestro driver did not start up; not retried, this job has used its ${MAESTRO_DRIVER_LOST_MAX:-3} driver retries"
    fi
    # Second kind of retry: the connection between Maestro and the device dropped (gRPC UNAVAILABLE caused by an adb transport error, "device offline"
    # or "Command failed (tcp:...): closed"). Never a flow's own failure: maestro_driver_lost refuses anything that reads like an assertion, and the
    # retry is bounded (once per flow, MAESTRO_DRIVER_LOST_MAX per job). The device is brought back and the driver warmed up again first.
    # Never after exit 124 or above: a flow that hung to its limit (or was killed) can be a hang of the app, whatever an earlier line of the log says.
    if [ "${attempt}" = "1" ] && [ "${rc}" -lt 124 ] && [ "${DRIVER_LOST_COUNT}" -lt "${MAESTRO_DRIVER_LOST_MAX:-3}" ] && maestro_driver_lost "${MAESTRO_OUT}/${name}.xml" "${mlog}"; then
      DRIVER_LOST_COUNT=$((DRIVER_LOST_COUNT + 1))
      echo "::warning title=Maestro driver connection lost::${name} (${MODE} boot): gRPC UNAVAILABLE from an adb transport error, not an assertion; restoring the device and retrying once (${DRIVER_LOST_COUNT} of ${MAESTRO_DRIVER_LOST_MAX:-3} for this job)"
      START_RETRIES="${START_RETRIES} ${name}"
      echo "driver-lost-retry: ${name} (${MODE} boot)" >> "${MAESTRO_OUT}/start-retries.txt"
      if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
        printf '\n**Maestro lost its device connection during %s (%s boot): retried once. Not a clean run for the issue #3 count.**\n' "${name}" "${MODE}" >> "${GITHUB_STEP_SUMMARY}"
      fi
      rm -rf "${dbg}"
      adb_recover "device offline during ${name}"
      warm_up_driver ${goes_on:+stay}
      [ -z "${RETRY_SEED:-}" ] || "${RETRY_SEED}"
      continue
    fi
    return "${rc}"
  done
  bash scripts/ci/timing.sh mark "flow ${name}"
}

# Harness for the slice 2 flows (SLICE2_ACCEPTANCE.md section 7). The database is shared and every seed resets it, so the order
# matters (table in docs/CI.md): 095 needs sister already joined (seed_joined); 091 and 067 need her NOT joined and a fresh invite
# (seed_invites); 067 leaves her joined, which 085 and 078 need; the pseudo boot re-seeds her joined.
# The identity is switched from the host, before the flow starts: one synchronous call that must answer {"ok":true}, so no tap can race it.
# (Switching inside a flow, between two sign-ins, is the part still done by the app link: see docs/CI.md "Identity switching".)
set_identity() { curl -fsS --max-time 10 -X POST "${STANDIN_URL}/__identity" -d "{\"name\":\"$1\"}" | grep -q '"ok":true'; }
seed_joined() { # sister is a joined member with consent records, made by the real join flow (nothing printed)
  stop_app
  node scripts/ci/maestro-seed.ts seed-joined
}
seed_invites() { # exports INVITE_LINK and USED_INVITE_LINK; the script prints nothing else on stdout
  local k v
  stop_app
  while IFS='=' read -r k v; do
    case "$k" in INVITE_LINK | USED_INVITE_LINK) export "$k=$v" ;; esac
  done < <(node scripts/ci/maestro-seed.ts seed)
  [ -n "${INVITE_LINK:-}" ] && [ -n "${USED_INVITE_LINK:-}" ]
}

# A seed empties the family tables. The app of the flow before is still open and still asks the server, and its reads and the seed's TRUNCATE can lock each other out
# ("deadlock detected", jobs 159848706723 and 163675110082). So the app is stopped before every seed (scripts/ci/test-reset.test.mjs checks it); every flow after a seed starts it again.
stop_app() { adb shell am force-stop "${APP_ID}" || true; }

# Slice 3 flows (family setup). Seeds come from e2e/support/seed-slice3.ts (needs the same environment as maestro-seed.ts, plus INVITE_ORIGIN for
# the handover). Order per flow: seed, then set_identity (only where the flow does not sign in itself), then run_flow. The owner-family flows
# and the activity flow sign in themselves (subflows/sign-in-as.yaml), so no set_identity for them.
seed_s3() { stop_app; node e2e/support/seed-slice3.ts "$1"; } # prints nothing for the seeds below except seed-handover
seed_person_choice() { stop_app; node e2e/support/seed-person-choice.ts "$1"; } # S5-B4: seed-family-people = seed-owner-family plus the managed adult "Xavier Xtra" (prints nothing)
seed_handover() { # exports HANDOVER_LINK; the seed prints nothing else on stdout
  local k v out
  stop_app
  # captured first: a failed seed inside <(...) is silent, and the link of an earlier seed would still be set
  out="$(node e2e/support/seed-slice3.ts seed-handover)" || { echo "::error title=Seed failed::seed-slice3.ts seed-handover exited non-zero"; exit 1; }
  while IFS='=' read -r k v; do
    case "$k" in HANDOVER_LINK) export "$k=$v" ;; esac
  done <<< "${out}"
  [ -n "${HANDOVER_LINK:-}" ]
}

shoot() {
  sleep 3
  adb exec-out screencap -p > "${MAESTRO_OUT}/screens/$1.png" || true
}
# Home, Settings, Your privacy and the lock screen are FLAG_SECURE (a security feature): screencap returns a blank image for them. These
# shots are kept, named "secure-*", so nobody mistakes the blank files for a bug; the readable screens come from design_screens below.
shoot_secure() {
  echo "FLAG_SECURE: capture is expected to be blank ($1)"
  shoot "$1"
}
# Design evidence (not a test): runs e2e/mobile/design-screens.yaml for the screens that can be captured (sign-in, invite, consent).
# $1: file name prefix, for example scale1-light. Failure only prints a warning. Seeds a fresh invite and a used one, and the identity.
design_screens() {
  local prefix="$1" root
  root="$(pwd)"
  mkdir -p "${MAESTRO_OUT}/screens"
  if ! { seed_invites && set_identity sister; }; then
    echo "::warning title=Design screens skipped::could not seed the invites for ${prefix}"
    return 0
  fi
  # Where Maestro writes a relative takeScreenshot path is not certain (run 50580103024 uploaded none of them), so mark the time and
  # afterwards collect this run's files from wherever they landed.
  local marker
  marker="$(mktemp)"
  if ! (cd "${MAESTRO_OUT}/screens" && timeout 240 maestro test -e "PREFIX=${prefix}" -e "INVITE_LINK=${INVITE_LINK}" -e "USED_INVITE_LINK=${USED_INVITE_LINK}" \
    "${root}/e2e/mobile/design-screens.yaml"); then
    echo "::warning title=Design screens incomplete::design-screens.yaml (${prefix}) did not finish; the screenshots taken before the failure are kept."
  fi
  local found=0 f
  while IFS= read -r -d '' f; do
    case "$f" in "${MAESTRO_OUT}/screens/"*) found=$((found + 1)); continue ;; esac
    echo "design screenshot found at ${f#"${root}/"}"
    mv "$f" "${MAESTRO_OUT}/screens/" && found=$((found + 1))
  done < <(find "${root}" "${HOME}/.maestro" "${MAESTRO_OUT}" -name "${prefix}-*.png" -newer "${marker}" -print0 2> /dev/null)
  rm -f "${marker}"
  echo "design screens ${prefix}: ${found} file(s) in ${MAESTRO_OUT#"${root}/"}/screens"
  bash scripts/ci/timing.sh mark "design screens ${prefix}"
}
# Font-scale checks (STORY-068, 087, 090). Opt-in with the design screenshots (DESIGN_SCREENS=1). Each flow runs at font scale 1.0 and 2.0 and
# asserts that its key control is whole and on screen. Unlike design_screens these ARE checks: a failed flow fails the job, after every flow has run.
# A flow whose screen is not in the tree yet is skipped with a notice, never failed. These screens are FLAG_SECURE, so NO screenshots are taken (they would be blank);
# the assertions read the accessibility tree (see docs/CI.md). Synthetic data only.
font_flow() { # $1: flow name, $2: scale label (scale1 or scale2)
  local name="$1" shot="$2" rc=0
  rm -f "${MAESTRO_OUT}/${name}-${shot}.xml"
  timeout 180 maestro test --format junit --output "${MAESTRO_OUT}/${name}-${shot}.xml" \
    --debug-output "${MAESTRO_OUT}/${name}-${shot}-debug" -e "STANDIN_URL=${STANDIN_URL:-}" -e "FONT_SCALE=${FONT_SCALE_NOW:-1.0}" "${FLOW_DIR}/${name}.yaml" || rc=$?
  if [ "${rc}" -ne 0 ]; then
    dump_diagnostics "${name}-${shot}"
    echo "::error title=Font-scale flow failed::${name} at ${shot} (maestro exit ${rc})"
  fi
  return "${rc}"
}
font_scale_shots() {
  local failed="" scale shot flow flows="STORY-068-font-scale-settings-member STORY-068-font-scale-settings-owner STORY-068-font-scale-leave-page STORY-090-font-scale-calm-home"
  if [ -f apps/mobile/src/ExportScreen.tsx ]; then
    flows="${flows} STORY-087-font-scale-export"
  else
    echo "::notice title=STORY-087 export screenshot skipped::apps/mobile/src/ExportScreen.tsx is not in this tree (PR #49 has not merged); STORY-087-font-scale-export is not run."
  fi
  mkdir -p "${MAESTRO_OUT}/screens"
  stop_app
  if ! node e2e/support/seed-slice3.ts seed-calm-family; then
    echo "::error title=Font-scale flows not run::seed-calm-family failed"
    return 1
  fi
  # STORY-068: the leave page says what stays only when something does (STORY-122), so sister gets one report that she added for brother. Its flow checks that both lists fit.
  if [ "$(psql "${SUPABASE_DB_URL}" -v ON_ERROR_STOP=1 -qAt -c "insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status)
      select m.own_profile_id, s.id, repeat('7', 64), repeat('8', 64), 'application/pdf', 100, 'ready' from auth.users s, auth.users b join public.memberships m on m.account_id = b.id
      where s.email = 'sister@example.test' and b.email = 'brother@example.test' returning 1")" != "1" ]; then
    echo "::error title=Font-scale flows not run::the report that sister added for brother could not be made"
    return 1
  fi
  for scale in 1.0 2.0; do
    shot="scale${scale%.*}"
    export FONT_SCALE_NOW="${scale}"
    adb shell settings put system font_scale "${scale}"
    echo "font_scale is now: $(adb shell settings get system font_scale | tr -d '\r') (${shot})"
    for flow in ${flows}; do
      font_flow "${flow}" "${shot}" || failed="${failed} ${flow}@${scale}"
    done
  done
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  bash scripts/ci/timing.sh mark "font-scale flows"
  if [ -n "${failed}" ]; then
    echo "font-scale flows that failed:${failed}"
    return 1
  fi
}

# M-86-1 / STORY-096 AC4: after the error-boundary flow, the app's own log lines must not hold the synthetic health-like text the flow crashed it with.
# Scans the whole logcat buffer, but only lines written by dev.fhr.app's process (scripts/ci/logcat-proof.sh; self-test test-logcat-proof.sh). Prints the
# process ids, the number of lines and, for a leak, the line number and tag only, never the line. The raw log stays in RUNNER_TEMP, not in the artefact.
logcat_proof() {
  local f="${RUNNER_TEMP:-/tmp}/logcat-096.txt" live pids n rc=0
  adb logcat -d -v threadtime > "${f}" 2> /dev/null || true
  live="$(adb shell pidof "${APP_ID}" 2> /dev/null | tr -d '\r' || true)"
  # shellcheck disable=SC2046
  pids="$(logcat_app_pids "${f}" "${live}" | tr '\n' ' ')"
  n="$(wc -l < "${f}" | tr -d ' ')"
  echo "logcat proof (M-86-1): ${n} log lines, app process id(s): ${pids:-none}"
  # The app's own code-only line that says how many release-logging seams it installed (4 = all). Printed as it is: it holds a code and a count, no text.
  echo "release_logging_installed / release_logging_degraded lines from the app's process:"
  # shellcheck disable=SC2086
  grep -E 'release_logging_(installed|degraded)' "${f}" | awk -v pids="$(printf '%s\n' ${pids} | paste -sd, -)" 'BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 } ($3 in ok)' \
    | sed -E 's/^.*(release_logging_(installed|degraded)[^}]*\}?).*$/\1/' | cut -c1-200 | head -n 12 || true
  # shellcheck disable=SC2086
  logcat_leaks "${f}" ${pids} || rc=$?
  rm -f "${f}"
  case "${rc}" in
    0) echo "logcat proof (M-86-1): no health-like text from the app's process" ;;
    1) echo "::error title=Health-like text in the app log (M-86-1)::the app wrote the synthetic crash text to logcat (lines above: number and tag only)" ;;
    *) echo "::error title=Logcat proof could not run (M-86-1)::no process id for ${APP_ID}, or no line of it in the log; nothing was checked" ;;
  esac
  return "${rc}"
}

# S5-B3 (STORY-051, STORY-080): the emergency card flows, and the two device scripts (e2e/mobile/STORY-051-device-checks.sh, STORY-080-signout-wipe.sh).
# Seeds: e2e/support/seed-s5b.ts. Each seed prints NAME=value lines (ids and synthetic names the flows need); seed_b exports them, so no name is written here.
seed_b() {
  local k v out
  stop_app
  # captured first: a failed seed inside <(...) is silent, and the flow then runs against a database nobody seeded (run 51338399973)
  out="$(node e2e/support/seed-s5b.ts "$1")" || { echo "::error title=Seed failed::seed-s5b.ts $1 exited non-zero"; exit 1; }
  while IFS='=' read -r k v; do
    case "$k" in MANAGED_ID | OTHER_ID | OTHER_NAME | PERSON_ID | WHO_A | NAME_A | WHO_B | OUT_CODE | OUT_VALUE | LATEST_CODE | LATEST_VALUE | BIG_CODE | BIG_VALUE | MANY_NAME | MANY_OUT_TOTAL | MANY_LATEST_TOTAL | MANY_OUT_HIDDEN_CODE | MANY_LATEST_HIDDEN_CODE) export "$k=$v" ;; esac
  done <<< "${out}"
}
# STORY-114 (correct a charted value with a reason). Seeds: e2e/support/seed-review.ts (made-up values; HDL_ID is the value the flows correct). The owner's flow runs at font scale 1.0 and again at 2.0 (AC-12).
s114_seed() {
  local out
  stop_app
  out="$(node e2e/support/seed-review.ts "$1")" || { echo "::error title=Seed failed::seed-review.ts $1 exited non-zero"; exit 1; }
  HDL_ID="$(sed -n 's/^HDL_ID=//p' <<< "${out}")"
  [ -n "${HDL_ID}" ] || { echo "::error title=Seed failed::seed-review.ts $1 printed no HDL_ID"; exit 1; }
}
s114_checks() {
  local failed="" HDL_ID="" out
  if [ ! -d apps/mobile/src/corrections ] || [ ! -f e2e/mobile/STORY-114-correct-value.yaml ]; then
    echo "::notice title=STORY-114 flows skipped::apps/mobile/src/corrections or the STORY-114 flows are not in this tree; nothing to run."
    return 0
  fi
  # the longest flow of the group: two corrections by two ways, about 40 look-ups (stopped at 360 s with four fifths done, job 159238012083)
  s114_seed seed-review
  FLOW_TIMEOUT=600 run_flow "STORY-114-correct-value" -e "HDL_ID=${HDL_ID}" && bash scripts/ci/assert-story114.sh "${HDL_ID}" owner || failed="${failed} STORY-114"
  s114_seed seed-review
  adb shell settings put system font_scale 2.0
  # 200% text: 9 min 19 s to about nine tenths of the steps (job 159267272006)
  FLOW_TIMEOUT=780 run_flow "STORY-114-correct-value" -e "HDL_ID=${HDL_ID}" && bash scripts/ci/assert-story114.sh "${HDL_ID}" owner || failed="${failed} STORY-114-font2"
  adb shell settings put system font_scale 1.0
  s114_seed seed-review-calm
  run_flow "STORY-114-correct-value-calm" -e "HDL_ID=${HDL_ID}" && bash scripts/ci/assert-story114.sh "${HDL_ID}" calm || failed="${failed} STORY-114-calm"
  # security (CA2): with "Correct" open over a chart (the activity and the sheet's own window: 2), every window of the app is FLAG_SECURE
  s114_seed seed-review
  run_flow "STORY-114-secure-sheet" -e "HDL_ID=${HDL_ID}" && bash scripts/ci/assert-secure-windows.sh 2 || failed="${failed} STORY-114-secure-sheet"
  stop_app
  out="$(node e2e/support/seed-review-viewer.ts)" || { echo "::error title=Seed failed::seed-review-viewer.ts exited non-zero"; exit 1; }
  HDL_ID="$(sed -n 's/^HDL_ID=//p' <<< "${out}")"
  [ -n "${HDL_ID}" ] || { echo "::error title=Seed failed::seed-review-viewer.ts printed no HDL_ID"; exit 1; }
  run_flow "STORY-114-correct-value-viewer" -e "HDL_ID=${HDL_ID}" || failed="${failed} STORY-114-viewer"
  bash scripts/ci/timing.sh mark "STORY-114 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-114 checks failed::${failed}"
    return 1
  fi
}
# STORY-114 AC-7, 9, 10, 11 and 15. Each case starts from a fresh review world; e2e/support/seed-s114.ts then breaks or changes one thing and reads it back.
s114_world() { # $1...: the seed command
  local out
  stop_app
  out="$("$@")" || { echo "::error title=Seed failed::$* exited non-zero"; exit 1; }
  HDL_ID="$(sed -n 's/^HDL_ID=//p' <<< "${out}")"
  DOC_A_ID="$(sed -n 's/^DOC_A_ID=//p' <<< "${out}")"
  [ -n "${HDL_ID}" ] && [ -n "${DOC_A_ID}" ] || { echo "::error title=Seed failed::$* printed no HDL_ID or DOC_A_ID"; exit 1; }
}
s114_step() { node e2e/support/seed-s114.ts "$@" || { echo "::error title=STORY-114 step failed::seed-s114.ts $1"; return 1; }; }
s114_rest() {
  local failed="" HDL_ID="" DOC_A_ID="" scale
  if [ ! -d apps/mobile/src/corrections ] || [ ! -f e2e/mobile/STORY-114-changed-meanwhile.yaml ]; then
    echo "::notice title=STORY-114 flows skipped::apps/mobile/src/corrections or the STORY-114 flows are not in this tree; nothing to run."
    return 0
  fi
  s114_world node e2e/support/seed-review.ts seed-review
  run_flow "STORY-114-changed-meanwhile" -e "HDL_ID=${HDL_ID}" && s114_step change-elsewhere "${HDL_ID}" &&
    run_flow "STORY-114-changed-meanwhile-save" -e "HDL_ID=${HDL_ID}" && s114_step check "${HDL_ID}" 55:38 38 false || failed="${failed} AC7"
  s114_world node e2e/support/seed-review.ts seed-review
  s114_step fault-on && run_flow "STORY-114-save-fails" -e "HDL_ID=${HDL_ID}" && s114_step fault-off &&
    run_flow "STORY-114-save-fails-retry" -e "HDL_ID=${HDL_ID}" && s114_step check "${HDL_ID}" 48:38 38 false || failed="${failed} AC9"
  s114_step fault-off || failed="${failed} AC9-cleanup" # also when the flow failed before it: the fault must not reach a later flow
  adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
  s114_world node e2e/support/seed-review.ts seed-review
  s114_step lose-picture "${DOC_A_ID}" && run_flow "STORY-114-no-picture" -e "HDL_ID=${HDL_ID}" && s114_step check "${HDL_ID}" 48:38 38 false || failed="${failed} AC10"
  s114_world node e2e/support/seed-review.ts seed-review
  s114_step trash-report "${DOC_A_ID}" && run_flow "STORY-114-source-deleted" -e "HDL_ID=${HDL_ID}" && s114_step check "${HDL_ID}" 48:38 38 true || failed="${failed} AC11"
  for scale in 1.0 2.0; do
    s114_world node e2e/support/seed-review.ts seed-review
    adb shell settings put system font_scale "${scale}"
    run_flow "STORY-114-report-remove-ask" -e "DOC_A_ID=${DOC_A_ID}" -e "FONT_SCALE=${scale}" || failed="${failed} AC15-font${scale}"
  done
  adb shell settings put system font_scale 1.0
  s114_world node e2e/support/seed-review.ts seed-review-calm
  run_flow "STORY-114-report-remove-ask" -e "DOC_A_ID=${DOC_A_ID}" -e "FONT_SCALE=1.0" || failed="${failed} AC15-calm"
  s114_world node e2e/support/seed-review-viewer.ts
  run_flow "STORY-114-report-remove-ask-viewer" -e "DOC_A_ID=${DOC_A_ID}" || failed="${failed} AC15-viewer"
  bash scripts/ci/timing.sh mark "STORY-114 flows, part 2"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-114 checks failed::${failed}"
    return 1
  fi
}
# S5-B10 (STORY-015, STORY-084): "See on report", and values whose report is gone. The Standard owner's two flows also run at font scale 2.0.
s015_seed() {
  local out
  stop_app
  out="$("$@")" || { echo "::error title=Seed failed::$* exited non-zero"; exit 1; }
  HDL_ID="$(sed -n 's/^HDL_ID=//p' <<< "${out}")"
  [ -n "${HDL_ID}" ] || { echo "::error title=Seed failed::$* printed no HDL_ID"; exit 1; }
}
# Two groups in two parts, one per font size, to keep each part under 30 min (docs/CI.md, "Android in parallel parts").
s015_present() {
  if [ ! -f apps/mobile/src/reports/SeeOnReport.tsx ] || [ ! -f e2e/mobile/STORY-015-source-link.yaml ]; then
    echo "::notice title=S5-B10 flows skipped::apps/mobile/src/reports/SeeOnReport.tsx or the STORY-015 flows are not in this tree; nothing to run."
    return 1
  fi
}
s015_scale() { # $1: font scale; adds to the caller's `failed`, sets the caller's HDL_ID
  local scale="$1"
  s015_seed node e2e/support/seed-review.ts seed-review
  adb shell settings put system font_scale "${scale}"
  run_flow "STORY-015-source-link" -e "HDL_ID=${HDL_ID}" || failed="${failed} STORY-015-font${scale}"
  run_flow "STORY-015-source-link-report" -e "HDL_ID=${HDL_ID}" || failed="${failed} STORY-015-report-font${scale}"
  seed_b seed-trends
  run_flow "STORY-084-source-deleted" || failed="${failed} STORY-084-font${scale}"
  adb shell settings put system font_scale 1.0
}
s015_checks() {
  local failed="" HDL_ID=""
  s015_present || return 0
  s015_scale 1.0
  # security: with a report page open, over a report (activity and page: 2 windows) and over a chart (activity, details and page: 3), every window of the app is FLAG_SECURE
  s015_seed node e2e/support/seed-review.ts seed-review
  run_flow "STORY-015-secure-report" -e "HDL_ID=${HDL_ID}" && bash scripts/ci/assert-secure-windows.sh 2 || failed="${failed} STORY-015-secure-report"
  run_flow "STORY-015-secure-chart" -e "HDL_ID=${HDL_ID}" && bash scripts/ci/assert-secure-windows.sh 3 || failed="${failed} STORY-015-secure-chart"
  s015_seed node e2e/support/seed-review.ts seed-review-calm
  run_flow "STORY-015-source-link-calm" -e "HDL_ID=${HDL_ID}" || failed="${failed} STORY-015-calm"
  s015_seed node e2e/support/seed-review-viewer.ts
  run_flow "STORY-015-source-link-viewer" -e "HDL_ID=${HDL_ID}" || failed="${failed} STORY-015-viewer"
  seed_b seed-trends-calm
  run_flow "STORY-084-source-deleted-calm" || failed="${failed} STORY-084-calm"
  bash scripts/ci/timing.sh mark "S5-B10 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-B10 checks failed::${failed}"
    return 1
  fi
}
s015_font200_checks() {
  local failed="" HDL_ID=""
  s015_present || return 0
  s015_scale 2.0
  bash scripts/ci/timing.sh mark "S5-B10 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-B10 checks failed::${failed}"
    return 1
  fi
}
# S5-B7 (STORY-026, STORY-027): the Trends flows. Seed `seed-trends` (Standard look) for the first two, `seed-trends-calm` (the owner chose Calm) for the Calm flow. Each flow signs in itself.
s5b7_checks() {
  local failed=""
  if [ ! -d apps/mobile/src/trends ] || [ ! -f e2e/mobile/STORY-026-trend-chart.yaml ]; then
    echo "::notice title=S5-B7 flows skipped::apps/mobile/src/trends or the STORY-026 flows are not in this tree; nothing to run."
    return 0
  fi
  seed_b seed-trends
  run_flow "STORY-026-trend-chart" || failed="${failed} STORY-026"
  seed_b seed-trends
  run_flow "STORY-027-multi-marker" || failed="${failed} STORY-027"
  run_flow "STORY-132-group-heading" || failed="${failed} STORY-132-group-heading" # the same family: both flows only read
  seed_b seed-trends-calm
  # 56 s on PR 171. On layout C the flow had three more look-ups and was about 108 s in, with the title, "More tests" and a list scroll of up to 60 s still to run, when 120 s killed it (job 159271130782)
  FLOW_TIMEOUT=240 run_flow "STORY-026-trend-chart-calm" || failed="${failed} STORY-026-calm"
  bash scripts/ci/timing.sh mark "S5-B7 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-B7 checks failed::${failed}"
    return 1
  fi
}
# STORY-110 (agree again): three flows, each with its own seed (e2e/support/seed-s110.ts). Each flow is named in its own call, so that the parts and names checks see it.
s110_seed() { # $1: seed command; sets S110_WHO, S110_NEW_OWNER and S110_MANAGED_ID from the printed NAME=value lines
  local k v out
  S110_WHO="" S110_NEW_OWNER="" S110_MANAGED_ID=""
  stop_app
  out="$(node e2e/support/seed-s110.ts "$1")" || { echo "::error title=Seed failed::seed-s110.ts $1 exited non-zero"; return 1; } # a failed seed inside <(...) is silent
  while IFS='=' read -r k v; do
    case "$k" in WHO) S110_WHO="$v" ;; NEW_OWNER) S110_NEW_OWNER="$v" ;; MANAGED_ID) S110_MANAGED_ID="$v" ;; esac
  done <<< "${out}"
  [ -n "${S110_WHO}" ]
}
s110_checks() {
  local failed="" S110_WHO S110_NEW_OWNER S110_MANAGED_ID
  [ -f e2e/mobile/STORY-110-agree-again.yaml ] || return 0
  { s110_seed seed-agree-again && run_flow "STORY-110-agree-again" -e "WHO=${S110_WHO}"; } || failed="${failed} STORY-110-agree-again"
  { s110_seed seed-agree-again-owner && run_flow "STORY-110-agree-again-owner" -e "WHO=${S110_WHO}" -e "NEW_OWNER=${S110_NEW_OWNER}"; } || failed="${failed} STORY-110-agree-again-owner"
  { s110_seed seed-agree-again-held && run_flow "STORY-110-agree-again-held" -e "WHO=${S110_WHO}" -e "MANAGED_ID=${S110_MANAGED_ID}"; } || failed="${failed} STORY-110-agree-again-held"
  bash scripts/ci/timing.sh mark "STORY-110 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-110 flows failed::${failed}"
    return 1
  fi
}
# STORY-089 (update check): the E2E build asks e2e/support/update-mock.ts (port 54992) instead of GitHub. Newer: Standard and Calm, at the default size and at 320x640 dp with
# 200% font. Same version: nothing shown, and the mock's log proves the app asked, with no query, cookie or authorization (AC7 on the device).
s089_screen() { # $1: small | default
  if [ "$1" = small ]; then
    adb shell wm size 320x640; adb shell wm density 160; adb shell settings put system font_scale 2.0
  else
    adb shell wm size reset; adb shell wm density reset; adb shell settings put system font_scale 1.0
  fi
}
s089_checks() {
  local failed="" look size seed version mock log
  node e2e/support/update-mock.ts > "${RUNNER_TEMP:-/tmp}/update-mock.log" 2>&1 &
  mock=$!
  curl -fsS --retry 10 --retry-connrefused --retry-delay 1 -o /dev/null http://127.0.0.1:54992/__log
  for look in standard calm; do
    seed=seed-trends
    [ "${look}" = calm ] && seed=seed-trends-calm
    for size in default small; do
      seed_b "${seed}"
      curl -fsS -X POST -o /dev/null 'http://127.0.0.1:54992/__control?mode=release&v=99.0.0'
      s089_screen "${size}"
      run_flow "STORY-089-update-available" || failed="${failed} newer-${look}-${size}"
      s089_screen default
    done
  done
  seed_b seed-trends
  version="$(adb shell dumpsys package "${APP_ID}" | tr -d '\r' | sed -n 's/^ *versionName=//p' | head -n 1)"
  curl -fsS -X POST -o /dev/null "http://127.0.0.1:54992/__control?mode=release&v=${version}"
  run_flow "STORY-089-same-version" || failed="${failed} same-version"
  log="$(curl -fsS http://127.0.0.1:54992/__log)"
  printf '%s' "${log}" | node -e 'const l = JSON.parse(require("fs").readFileSync(0, "utf8")); const bad = l.filter((r) => r.method !== "GET" || r.url.includes("?") || r.headers.cookie || r.headers.authorization); if (l.length < 1 || bad.length) { console.error(`requests: ${l.length}, not plain: ${bad.length}`); process.exit(1); }' || failed="${failed} request-log"
  kill "${mock}" 2> /dev/null || true
  bash scripts/ci/timing.sh mark "STORY-089 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-089 flows failed::${failed}"
    return 1
  fi
}
# S5-A11 (STORY-014, STORY-013 AC-8): the Values to check flows. Seeds: e2e/support/seed-review.ts (each prints NAME=value lines the flows read; nothing is typed in a flow). The AC-8 flow runs alone and last (its seed
# routes with the shipped floors), one flow at a time. Skipped with a notice while the screens are absent from the tree.
# A Maestro flow does not see exported variables: each name a flow uses is passed with -e below (scripts/ci/flow-env.test.mjs fails when one is missing).
seed_review() {
  local k v
  stop_app
  # nothing of the seed before may be passed for this one: with set -u a name this seed did not print stops the script
  unset DOC_A_ID LDL_ID PENDING_COUNT PENDING_LEFT_AFTER_ONE A_CHECKED_LINE START_WORDS WAITING_COUNT
  while IFS='=' read -r k v; do
    case "$k" in *_ID | PENDING_COUNT | PENDING_A | PENDING_LEFT_AFTER_ONE | *_CHECKED_LINE | START_WORDS | OWNER_NAME | WAITING_COUNT | ACCEPTED_COUNT) export "$k=$v" ;; esac
  done < <(node e2e/support/seed-review.ts "$1")
}
s5a11_checks() {
  local failed=""
  if [ ! -d apps/mobile/src/review ] || [ ! -f e2e/mobile/STORY-014-value-review.yaml ]; then
    echo "::notice title=S5-A11 flows skipped::apps/mobile/src/review or the STORY-014 flows are not in this tree; nothing to run."
    return 0
  fi
  seed_review seed-review
  # The longest flow (about 115 steps). At 320x640 a step that has to scroll takes about 7 s more, and with 240 s it was killed on its way, at about 85% of its steps with none failed (job 158658090541).
  FLOW_TIMEOUT=600 run_flow "STORY-014-value-review" -e "DOC_A_ID=${DOC_A_ID}" -e "PENDING_COUNT=${PENDING_COUNT}" -e "PENDING_LEFT_AFTER_ONE=${PENDING_LEFT_AFTER_ONE}" \
    -e "A_CHECKED_LINE=${A_CHECKED_LINE}" -e "START_WORDS=${START_WORDS}" || failed="${failed} STORY-014"
  seed_review seed-review-ai
  run_flow "STORY-014-ai-and-rest" || failed="${failed} STORY-014-ai"
  seed_review seed-review-calm
  run_flow "STORY-014-value-review-calm" -e "PENDING_COUNT=${PENDING_COUNT}" || failed="${failed} STORY-014-calm"
  seed_review seed-routing
  run_flow "STORY-013-routing" -e "LDL_ID=${LDL_ID}" -e "WAITING_COUNT=${WAITING_COUNT}" || failed="${failed} STORY-013"
  bash scripts/ci/timing.sh mark "S5-A11 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-A11 checks failed::${failed}"
    return 1
  fi
}
# STORY-014 (design section 154): on "Check this value" at 320x640, "Yes" and "No" keep their place when the offline note and then the save error appear; both looks, both font sizes. The places come from
# `maestro hierarchy` between the flows (scripts/ci/review-places.mjs). At the normal size the offline note's and the error's first line must be in view with "Yes": if the error's is not, it goes back to design.
# Design section 155: once "Yes" is usable nothing above it is still on its way, so the places read then and a second later are the same. (Maestro cannot read them at the very instant; the web spec and the unit tests do.)
# Design section 159: "in view" means the whole first line (32 dp in Calm, 20 in Standard since STORY-132: typeLook.text) above 592, where a 48 dp bar would start (the emulator's own is 24 dp, from 616); and the notices stand straight
# under "No": the offline note 8 dp, the error's text 24 dp in Calm (8 and the banner's 16) and 20 in Standard (8 and the 12 that Banner in kit.tsx has in the new look), wherever the screen is scrolled to.
s154_places() { timeout 90 maestro hierarchy > "$1" 2> "$1.err" || { echo "::error title=no hierarchy dump::maestro hierarchy failed"; return 1; }; }
s154_case() { # $1: a name for the dumps, $2: the font scale
  local d="${MAESTRO_OUT}/check-notices" line=20 error_gap=20
  case "$1" in seed-review-calm-*) line=32 error_gap=24 ;; esac
  run_flow "STORY-014-notices-open" && s154_places "${d}/$1-open.json" &&
    sleep 1 && s154_places "${d}/$1-open-later.json" && node scripts/ci/review-places.mjs same "${d}/$1-open.json" "${d}/$1-open-later.json" &&
    adb shell cmd connectivity airplane-mode enable && run_flow "STORY-014-notices-offline" && s154_places "${d}/$1-offline.json" &&
    node scripts/ci/review-places.mjs same "${d}/$1-open.json" "${d}/$1-offline.json" &&
    { [ "$2" != "1.0" ] || { node scripts/ci/review-places.mjs in-view "${d}/$1-offline.json" review-offline-reason "${line}" 592 &&
      node scripts/ci/review-places.mjs gap "${d}/$1-offline.json" review-no review-offline-reason 8; }; } &&
    adb shell cmd connectivity airplane-mode disable && node e2e/support/review-fault.ts on && run_flow "STORY-014-notices-error" && s154_places "${d}/$1-error.json" &&
    node scripts/ci/review-places.mjs same "${d}/$1-open.json" "${d}/$1-error.json" &&
    { [ "$2" != "1.0" ] || { node scripts/ci/review-places.mjs in-view "${d}/$1-error.json" review-save-error "${line}" 592 &&
      node scripts/ci/review-places.mjs gap "${d}/$1-error.json" review-no review-save-error "${error_gap}"; }; } &&
    run_flow "STORY-014-notices-see"
}
s154_checks() {
  local failed="" seed scale
  if [ ! -f e2e/mobile/STORY-014-notices-open.yaml ]; then
    echo "::notice title=Check notices flows skipped::the STORY-014 notices flows are not in this tree; nothing to run."
    return 0
  fi
  mkdir -p "${MAESTRO_OUT}/check-notices"
  adb shell wm size 320x640; adb shell wm density 160
  for seed in seed-review seed-review-calm; do
    for scale in 1.0 2.0; do
      seed_review "${seed}"
      adb shell settings put system font_scale "${scale}"
      s154_case "${seed}-font${scale}" "${scale}" || failed="${failed} ${seed}-font${scale}"
      # whatever happened: the next case, and the next group, start online and with a database that saves
      adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
      node e2e/support/review-fault.ts off || failed="${failed} fault-off"
      sleep 5 # the emulator's network is not back at once, and the next case starts with a sign-in
    done
  done
  adb shell wm size reset; adb shell wm density reset; adb shell settings put system font_scale 1.0
  bash scripts/ci/timing.sh mark "check notices flows"
  if [ -n "${failed}" ]; then
    echo "::error title=Check notices checks failed::${failed}"
    return 1
  fi
}
# The device scripts read the app's files with `adb shell run-as dev.fhr.app ...`, which needs a debuggable app; the E2E build is a release build. The google_apis
# emulator image has `su`, so a shim `adb` earlier in PATH turns `shell|exec-out run-as <pkg> <args>` into the same command as root inside /data/data/<pkg>. It
# falls back to the real run-as when `su` does not answer. The scripts themselves are not changed (they are protected).
install_runas_shim() {
  local real dir bt
  real="$(command -v adb)"
  dir="${RUNNER_TEMP:-/tmp}/adb-shim"
  mkdir -p "${dir}"
  cat > "${dir}/adb" << 'SHIM'
#!/bin/sh
real="__REAL_ADB__"
if { [ "$1" = shell ] || [ "$1" = exec-out ]; } && [ "$2" = run-as ] && "$real" shell "su 0 id" 2> /dev/null | grep -q 'uid=0'; then
  mode="$1"; pkg="$3"; shift 3
  cmd="cd /data/data/$pkg &&"
  for a in "$@"; do cmd="$cmd '$a'"; done
  exec "$real" "$mode" "su 0 sh -c \"$cmd\""
fi
exec "$real" "$@"
SHIM
  sed -i "s|__REAL_ADB__|${real}|" "${dir}/adb"
  chmod +x "${dir}/adb"
  export PATH="${dir}:${PATH}"
  bt="$(ls -d "${ANDROID_HOME:-/usr/local/lib/android/sdk}"/build-tools/* 2> /dev/null | sort -V | tail -n 1 || true)"
  [ -z "${bt}" ] || export PATH="${bt}:${PATH}" # aapt2, for the `backup` check
  echo "adb shim for run-as installed; su answers: $(adb shell 'su 0 id' 2> /dev/null | tr -d '\r' | cut -c1-40 || true); aapt2: $(command -v aapt2 || echo none)"
}
# STORY-080: React Native's OkHttp client must keep no disk cache. RN 0.88.2 would write every 200 GET (PostgREST reads, signed-download bodies) to cache/http-cache as plain files
# (OkHttpClientProvider.kt:61-77); the app sets a client without it (modules/fhr-http-cache) and the sign-out wipe deletes the folder. Fresco's image caches (cache/image_cache,
# cache/image_manager_disk_cache) are checked too. Positive control first: a probe file is created in cache/ the same way, must be listed, and is deleted, so an empty or broken listing
# (a failed run-as, a shim that prints nothing) cannot pass. Counts file names only; nothing is read. Any file under the three folders fails.
assert_no_http_cache() {
  local when="$1" out n probe="cache/.fhr-probe-$$"
  if ! adb shell run-as "${APP_ID}" sh -c "echo probe > ${probe}" > /dev/null 2>&1; then
    echo "::error title=cache check cannot write its probe ${when}::run-as did not create a file in cache/"; return 1
  fi
  out="$(adb shell run-as "${APP_ID}" find cache -type f 2>&1 | tr -d '\r' || true)"
  adb shell run-as "${APP_ID}" rm -f "${probe}" > /dev/null 2>&1 || true
  if ! printf '%s\n' "${out}" | grep -qF "${probe}"; then
    echo "::error title=cache check positive control failed ${when}::the probe file was not listed; the listing cannot be trusted"; printf '%s\n' "${out}" | head -n 3; return 1
  fi
  n="$(printf '%s\n' "${out}" | grep -cE '^cache/(http-cache|image_cache|image_manager_disk_cache)/' || true)"
  if [ "${n}" -ne 0 ]; then
    echo "::error title=STORY-080 network cache files exist ${when}::${n} file(s) under cache/http-cache, image_cache or image_manager_disk_cache (names only below)"
    printf '%s\n' "${out}" | grep -E '^cache/(http-cache|image_cache|image_manager_disk_cache)/' | head -n 20 | sed -E 's#[0-9a-f]{16,}#<hex>#g'
    return 1
  fi
  echo "ok: no http-cache or Fresco image cache files ${when} (probe listed)"
}
# STORY-028 (contract S5-B8): a start without a connection, in Standard and then in Calm. The seed has no Calm form, so the account gets its look here, as seed-trends-calm does.
s028_offline_start() {
  local look rc=0
  for look in standard calm; do
    seed_b seed-emergency-offline
    if [ "${look}" = calm ]; then psql "${SUPABASE_DB_URL}" -q -c "update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now()" || return 1; fi
    run_flow "STORY-028-offline-start" -e "WHO=sister" -e "NAME=Sita Sister" -e "MANAGED_ID=${MANAGED_ID}" -e "LOOK=${look}" || rc=1
    adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true # the flow does it itself, if it gets that far
  done
  return "${rc}"
}
s5b3_checks() {
  local failed="" step
  if [ ! -d apps/mobile/src/emergency ] || [ ! -f e2e/mobile/STORY-051-emergency-card-offline.yaml ]; then
    echo "::notice title=S5-B3 flows skipped::apps/mobile/src/emergency or the STORY-051 flows are not in this tree; nothing to run."
    return 0
  fi
  # local: the limit ends with this function, so the flows after it keep the caller's. An `export ...=120` "restore" here cut STORY-092 off at 120 s (job 158143203371).
  local -x FLOW_TIMEOUT=240
  install_runas_shim
  # 1. the offline cold start (cards saved online, then flight mode). Leaves the encrypted store on the phone for the device checks below.
  seed_b seed-emergency-offline
  run_flow "STORY-051-emergency-card-offline" -e "WHO=sister" -e "MANAGED_ID=${MANAGED_ID}" -e "OTHER_ID=${OTHER_ID}" -e "OTHER_NAME=${OTHER_NAME}" || failed="${failed} offline-flow"
  adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
  # the flow above read profiles, documents and cards over the network: none of it may sit in an HTTP cache on disk
  assert_no_http_cache "after the STORY-051 offline flow's reads" || failed="${failed} http-cache-after-reads"
  for step in encrypted prefs backup permissions; do
    echo "--- STORY-051-device-checks.sh ${step}"
    sh e2e/mobile/STORY-051-device-checks.sh "${step}" || failed="${failed} device-${step}"
  done
  echo "--- STORY-051-device-checks.sh keyed (needs plain sqlite3 on the runner: $(command -v sqlite3 || echo MISSING))"
  sh e2e/mobile/STORY-051-device-checks.sh keyed || failed="${failed} device-keyed"
  echo "--- bmgr (R3.4, informational): what the backup manager says about the package"
  adb shell bmgr backupnow "${APP_ID}" 2>&1 | tr -d '\r' | head -n 8 || true
  # R5.4: damage the saved store on disk, then a flow checks that the app survives a cold start offline and says the cards are not saved (a damaged store reads as none).
  echo "--- STORY-051-device-checks.sh damaged, then STORY-051-damaged-store"
  sh e2e/mobile/STORY-051-device-checks.sh damaged || failed="${failed} device-damaged"
  run_flow "STORY-051-damaged-store" || failed="${failed} damaged-store-flow"
  adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
  # 1b. the app starts without a connection: what Home says, and that it loads when the connection is back
  s028_offline_start || failed="${failed} offline-start"
  # 2. the single-card rule
  seed_b seed-emergency-alone
  run_flow "STORY-051-emergency-card-single" -e "WHO=owner" || failed="${failed} single-flow"
  # the app's own proof that the store is encrypted with the key it keeps (the key never leaves the app); needs a single card, so the owner-alone seed above
  adb logcat -c
  run_flow "STORY-051-db-selfcheck" -e "WHO=owner" || failed="${failed} db-selfcheck"
  print_selfcheck_codes
  # 3. two taps, Standard and Calm
  seed_b seed-emergency-standard
  run_flow "STORY-051-emergency-card-two-taps" -e "SEED=seed-emergency-standard" -e "PERSON_ID=${PERSON_ID}" -e "WHO=brother" || failed="${failed} two-taps-standard"
  seed_b seed-emergency-calm
  run_flow "STORY-051-emergency-card-two-taps" -e "SEED=seed-emergency-calm" -e "PERSON_ID=${PERSON_ID}" -e "WHO=brother" || failed="${failed} two-taps-calm"
  # 3b. S5-B8 health summary (STORY-028): Standard at normal and at font scale 2.0, then Calm (the seeds print the ids and values the flows read)
  # the values the STORY-028 flows read, printed by the seed just before; rebuilt after every seed
  summary_args() {
    SUMMARY_ARGS=(-e "OUT_CODE=${OUT_CODE}" -e "OUT_VALUE=${OUT_VALUE}" -e "LATEST_CODE=${LATEST_CODE}" -e "LATEST_VALUE=${LATEST_VALUE}" -e "BIG_CODE=${BIG_CODE}" -e "BIG_VALUE=${BIG_VALUE}"
      -e "MANY_NAME=${MANY_NAME}" -e "MANY_OUT_TOTAL=${MANY_OUT_TOTAL}" -e "MANY_LATEST_TOTAL=${MANY_LATEST_TOTAL}" -e "MANY_OUT_HIDDEN_CODE=${MANY_OUT_HIDDEN_CODE}" -e "MANY_LATEST_HIDDEN_CODE=${MANY_LATEST_HIDDEN_CODE}" -e "WHO=owner")
  }
  # STORY-028 turns airplane mode on (SC-12) and off again only if it gets that far: a failure in between left it on, and every later flow then failed at sign-in (PR #114, job 157960367698)
  airplane_off() { adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true; }
  seed_b seed-summary
  summary_args
  run_flow "STORY-028-health-summary" "${SUMMARY_ARGS[@]}" || failed="${failed} summary-standard"
  airplane_off
  summary_hierarchy standard standard
  adb shell settings put system font_scale 2.0
  seed_b seed-summary
  summary_args
  # at 200% text this person's page is about 15 tall cards long: 126 s were used two thirds of the way through the flow (job 159165105769), so 240 s would not be enough
  FLOW_TIMEOUT=600 run_flow "STORY-028-health-summary" "${SUMMARY_ARGS[@]}" || failed="${failed} summary-standard-font200"
  airplane_off
  summary_hierarchy standard-font200 standard
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  seed_b seed-summary-calm
  summary_args
  # 102 s when it passed on layout C, with the footer search now allowed 30 s longer: the usual 120 s would kill it
  FLOW_TIMEOUT=240 run_flow "STORY-028-health-summary-calm" "${SUMMARY_ARGS[@]}" || failed="${failed} summary-calm"
  airplane_off
  run_flow "STORY-028-calm-home-for-hierarchy" || echo "::warning title=Calm Home for the hierarchy::could not return to Calm Home; the hierarchy below may be of another tab"
  summary_hierarchy calm calm
  # 4. sign-out wipe: part A, the disk check, part B, the disk check (the driver script runs maestro itself)
  seed_b seed-emergency-two-accounts
  echo "--- STORY-080-signout-wipe.sh"
  local mshim; mshim="$(install_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)"
  rm -f "${MAESTRO_OUT}/driver-failed.txt"
  adb logcat -c # so the offline_* codes printed after each part are the ones around this sign-out
  PATH="${mshim}:${PATH}" WHO_A="${WHO_A}" NAME_A="${NAME_A}" WHO_B="${WHO_B}" sh e2e/mobile/STORY-080-signout-wipe.sh || {
    failed="${failed} signout-wipe"
    # what is on disk when the wipe check failed: names, sizes and times only (no content)
    echo "--- no_backup after the failed wipe check (ls -la, names and sizes only)"
    adb shell "su 0 sh -c 'ls -la /data/data/${APP_ID}/no_backup'" 2>&1 | tr -d '\r' | head -n 20 || true
    adb shell "date" 2>&1 | tr -d '\r' || true
  }
  assert_no_http_cache "after the STORY-080 sign-out wipe" || failed="${failed} http-cache-after-signout"
  # the diagnostics of any flow the driver script's maestro shim saw fail (run_flow's own dump, which the shim cannot call)
  if [ -r "${MAESTRO_OUT}/driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/driver-failed.txt"
  fi
  # 5. the locked deep link: the card route fhr://emergency behind the app lock. The device needs a credential (PIN 1234, as the lock flows set it).
  # The flow turns the app lock on itself (Settings, lock-toggle) and waits 8 s; the E2E build locks after 5 s (E2E_BACKGROUND_LOCK_MS), so no run waits 5 minutes.
  seed_b seed-emergency-alone
  adb shell locksettings set-pin 1234
  run_flow "STORY-051-locked-deeplink" -e "WHO=owner" -e "ROUTE=fhr://emergency" || failed="${failed} locked-deeplink"
  adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
  bash scripts/ci/timing.sh mark "S5-B3 flows and device checks"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-B3 checks failed::${failed}"
    return 1
  fi
}

# A `maestro` shim for scripts that call `maestro test` themselves (STORY-080-signout-wipe.sh, protected): it adds the JUnit output and --debug-output that run_flow adds, and on a
# failure runs dump_diagnostics (exported below), so a failure shows where the flow stopped. A call that already has --debug-output (run_flow's) passes through unchanged.
install_maestro_shim() {
  local real dir
  real="$(command -v maestro)"
  dir="${RUNNER_TEMP:-/tmp}/maestro-shim"
  mkdir -p "${dir}"
  cat > "${dir}/maestro" << 'SHIM'
#!/usr/bin/env bash
real="__REAL_MAESTRO__"
case " $* " in *" --debug-output "*) exec "${real}" "$@" ;; esac
[ "${1:-}" = test ] || exec "${real}" "$@"
shift
name=""
for a in "$@"; do case "$a" in *.yaml) name="$(basename "$a" .yaml)" ;; esac; done
[ -n "${name}" ] || exec "${real}" test "$@"
rc=0
timeout "${FLOW_TIMEOUT:-240}" "${real}" test --format junit --output "${MAESTRO_OUT}/${name}.xml" --debug-output "${MAESTRO_OUT}/${name}-debug" "$@" || rc=$?
# `sh` does not pass exported bash functions on, so the shim cannot call dump_diagnostics: it records the failed flow, and run-maestro.sh dumps the diagnostics when the driver script has returned
if [ "${rc}" -ne 0 ]; then
  echo "${name}" >> "${MAESTRO_OUT}/driver-failed.txt"; echo "::error title=Flow failed in a driver script::${name} (maestro exit ${rc})"
  bash "${FHR_REPO_ROOT}/scripts/ci/failed-flow-snapshot.sh" "${name}" || true # now, before the driver's next flow
fi
# after a STORY-080 flow, before the driver script's next step (the disk check): the app's code-only offline_* lifecycle lines, in order
case "${name}" in STORY-080-*) echo "--- offline_* codes of the app after ${name}"; bash "${FHR_REPO_ROOT}/scripts/ci/print-offline-codes.sh" ;; esac
exit "${rc}"
SHIM
  sed -i "s|__REAL_MAESTRO__|${real}|" "${dir}/maestro"
  chmod +x "${dir}/maestro"
  echo "${dir}"
}
# Prints, from the app's own process, the code-only db_selfcheck_* log lines (the step codes of the self-check), for the flow that just ran. Codes only: the match, cut at 160 characters, 64-hex runs masked.
print_selfcheck_codes() {
  local f="${RUNNER_TEMP:-/tmp}/logcat-selfcheck.txt" live pids
  adb logcat -d -v threadtime > "${f}" 2> /dev/null || true
  live="$(adb shell pidof "${APP_ID}" 2> /dev/null | tr -d '\r' || true)"
  pids="$(logcat_app_pids "${f}" "${live}" | tr '\n' ' ')"
  echo "db_selfcheck_* log codes from the app's process (pids: ${pids:-none}):"
  # shellcheck disable=SC2086
  awk -v pids="$(printf '%s\n' ${pids} | paste -sd, -)" 'BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 } ($3 in ok) && /db_selfcheck_/' "${f}" \
    | sed -E 's/^.*(db_selfcheck_[^}]*\}?).*$/\1/; s/[0-9a-fA-F]{64,}/<hex>/g' | cut -c1-160 | head -n 40 || true
  rm -f "${f}"
}

# S5-B5 DS-16: a file shared into the app while the disclaimer step is due waits behind the step, and the upload opens with it after "I understand"; the shared file is not copied to shared storage meanwhile.
# adb flags (Android Developers, "Android Debug Bridge", https://developer.android.com/tools/adb, "Specification for intent arguments", read 21 Dec 2026): `-a action`, `-t mime_type`, `-n component`
# (an explicit intent, `package/.Activity`), `--eu extra_key extra_uri_value` ("Add URI data as a key-value pair") and `--grant-read-uri-permission` (FLAG_GRANT_READ_URI_PERMISSION). UNVERIFIED on the emulator:
# that the shell may grant the MediaStore content URI to the app, and that the app has a SEND handler (checked in the APK's manifest first: without one the step is skipped with a notice).
ds16_share_while_step_due() {
  local bt manifest id uri before after rc=0
  bt="$(ls -d "${ANDROID_HOME:-/usr/local/lib/android/sdk}"/build-tools/* 2> /dev/null | sort -V | tail -n 1 || true)"
  manifest="$("${bt:+${bt}/}aapt2" dump xmltree "${APK_PATH}" --file AndroidManifest.xml 2> /dev/null || true)"
  if ! grep -q 'android.intent.action.SEND' <<< "${manifest}"; then
    echo "::notice title=DS-16 skipped::the app's manifest declares no android.intent.action.SEND handler yet (the share intake, UP-10), so there is nothing to share to."
    return 0
  fi
  stop_app
  node e2e/support/seed-disclaimer.ts seed-disclaimer-unacknowledged || return 1
  adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-ds16-share.pdf > /dev/null
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/fhr-ds16-share.pdf" > /dev/null 2>&1 || true
  adb shell content call --uri content://media/external_primary/file --method scan_volume --arg external_primary > /dev/null 2>&1 || true
  sleep 3
  id="$(adb shell content query --uri content://media/external/downloads --projection _id --where "_display_name='fhr-ds16-share.pdf'" 2> /dev/null | tr -d '\r' | sed -n 's/.*_id=\([0-9][0-9]*\).*/\1/p' | head -n 1)"
  if [ -z "${id}" ]; then echo "::error title=DS-16::the pushed file is not in the media index, so there is no content URI to share"; return 1; fi
  uri="content://media/external/downloads/${id}"
  before="$(adb shell find /sdcard -type f 2> /dev/null | tr -d '\r' | sort)"
  run_flow "STORY-090-disclaimer-share-wait" || return 1
  adb shell am start -a android.intent.action.SEND -t application/pdf --eu android.intent.extra.STREAM "${uri}" --grant-read-uri-permission -n "${APP_ID}/.MainActivity" || rc=1
  sleep 3
  after="$(adb shell find /sdcard -type f 2> /dev/null | tr -d '\r' | sort)"
  if [ "${before}" != "${after}" ]; then echo "::error title=DS-16 leak::files appeared in shared storage after the share (names below)"; diff <(printf '%s\n' "${before}") <(printf '%s\n' "${after}") | grep '^[<>]' | head -n 10; rc=1; fi
  run_flow "STORY-090-disclaimer-share-continue" || rc=1
  after="$(adb shell find /sdcard -type f 2> /dev/null | tr -d '\r' | sort)"
  if [ "${before}" != "${after}" ]; then echo "::error title=DS-16 leak::files appeared in shared storage after the upload opened (names below)"; diff <(printf '%s\n' "${before}") <(printf '%s\n' "${after}") | grep '^[<>]' | head -n 10; rc=1; fi
  adb shell rm /sdcard/Download/fhr-ds16-share.pdf > /dev/null 2>&1 || true
  return "${rc}"
}

relaunch() {
  adb shell am force-stop "${APP_ID}" || true
  adb shell monkey -p "${APP_ID}" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1 || true
}

dup_seed() { # exports what e2e/support/seed-duplicates.ts printed
  local k v
  stop_app
  while IFS='=' read -r k v; do case "$k" in WHO | PARENT | OWNER_PROFILE) export "$k=$v" ;; esac; done < <(node e2e/support/seed-duplicates.ts "$1")
}
split_flow_env() { # one pair per line; ";" separates when present (values may then hold spaces), else spaces
  case "$1" in
    *";"*) printf '%s\n' "$1" | tr ';' '\n' | sed -E 's/^ +//' ;;
    *) printf '%s\n' "$1" | tr ' ' '\n' ;;
  esac
}

# Fast loop (android-flows.yml, docs/CI.md "Fast Android loop"): only the flows named in FLOWS_ONLY, after one seed group, then exit. Nothing else of the english boot runs.
#   FLOWS_ONLY  space-separated flow names (files in e2e/mobile, without .yaml); each is checked against ^[A-Za-z0-9._-]+$ and for existence
#   SEED_GROUP  none | joined | invites | s3:<cmd> | person:<cmd> | b:<cmd> | s5a:<cmd> | dup:<cmd> | s110:<cmd> (<cmd> is a seed command of e2e/support/seed-slice3.ts, seed-person-choice.ts, seed-s5b.ts, seed-s5a.ts, seed-duplicates.ts, seed-s110.ts)
#   IDENTITY    stand-in identity to set after the seed (sister, owner, ...); `joined` and `invites` set sister themselves
#   FLOW_ENV    KEY=VALUE pairs passed to every flow with -e: separated by ";" when a value holds spaces (end with ";" for a single such pair), else by spaces. What a seed printed is passed automatically.
# The seed runs once, before the first flow (the state is not reset between flows, as in a real run order); list one flow per run when a flow changes its own data.
if [ -n "${FLOWS_ONLY:-}" ]; then
  echo "fast loop: flows '${FLOWS_ONLY}', seed group '${SEED_GROUP:-none}'"
  extra=()
  case "${SEED_GROUP:-none}" in
    none) ;;
    joined) seed_joined; set_identity sister ;;
    invites) seed_invites; set_identity sister; extra+=(-e "INVITE_LINK=${INVITE_LINK}" -e "USED_INVITE_LINK=${USED_INVITE_LINK}") ;;
    s3:*) seed_s3 "${SEED_GROUP#s3:}" ;;
    person:*) seed_person_choice "${SEED_GROUP#person:}" ;;
    s110:*) stop_app; while IFS='=' read -r k v; do case "$k" in WHO | NEW_OWNER | MANAGED_ID) extra+=(-e "${k}=${v}") ;; esac; done < <(node e2e/support/seed-s110.ts "${SEED_GROUP#s110:}") ;;
    b:*) seed_b "${SEED_GROUP#b:}"; for v in MANAGED_ID OTHER_ID OTHER_NAME PERSON_ID WHO_A NAME_A WHO_B; do [ -z "${!v:-}" ] || extra+=(-e "${v}=${!v}"); done ;;
    s5a:*) a7_seed "${SEED_GROUP#s5a:}"; for v in WHO VIEWER PERSON_ID OWNER_PROFILE PATIENT_A PATIENT_B RAVI; do [ -z "${!v:-}" ] || extra+=(-e "${v}=${!v}"); done ;;
    dup:*) dup_seed "${SEED_GROUP#dup:}"; for v in WHO PARENT OWNER_PROFILE; do [ -z "${!v:-}" ] || extra+=(-e "${v}=${!v}"); done ;;
    *) echo "::error::unknown SEED_GROUP '${SEED_GROUP}'"; exit 2 ;;
  esac
  [ -z "${IDENTITY:-}" ] || set_identity "${IDENTITY}"
  while IFS= read -r kv; do
    [ -n "${kv}" ] || continue
    case "${kv}" in [A-Za-z_]*=*) extra+=(-e "${kv}") ;; *) echo "::error::FLOW_ENV entry '${kv}' is not KEY=VALUE"; exit 2 ;; esac
  done < <(split_flow_env "${FLOW_ENV:-}")
  export FLOW_TIMEOUT="${FLOW_TIMEOUT:-240}"
  failed_flows=""
  for f in ${FLOWS_ONLY}; do
    if ! printf '%s' "${f}" | grep -Eq '^[A-Za-z0-9._-]+$' || [ ! -f "${FLOW_DIR}/${f}.yaml" ]; then echo "::error::no flow '${f}' in ${FLOW_DIR}"; failed_flows="${failed_flows} ${f}"; continue; fi
    if run_flow "${f}" "${extra[@]}"; then echo "PASS ${f}"; else echo "FAIL ${f}"; failed_flows="${failed_flows} ${f}"; fi
  done
  if [ -n "${failed_flows}" ]; then echo "::error title=Flows failed::${failed_flows}"; exit 1; fi
  echo "all flows passed"
  exit 0
fi

# The groups of the English boot (and the two other boots). Which part runs which: scripts/ci/android-parts.sh. Each group seeds what it needs and leaves no state another group relies on.
group_sign_in() {
  local -x FLOW_TIMEOUT=120
  # The AVD starts in English (en-US). A failure here fails the job (this is the blocking flow).
  # The smoke flow signs in first (Q1 = A), as member "sister": she must already be a joined member, or the hook answers invite_only.
  seed_joined
  set_identity sister
  run_flow "STORY-095-api36-smoke" # blocking: a failure exits the script here
  # Slice 2 flows, all blocking, in the English boot.
  FLOW_TIMEOUT=240
  seed_invites
  set_identity sister
  run_flow "STORY-091-consent" -e "INVITE_LINK=${INVITE_LINK}"
  # The flow ends on the positive path (the decline steps come first and the flow goes on): the final state is one account, profile and
  # membership and two consent records. "Declined leaves nothing" is proved by the web spec and the integration test.
  bash scripts/ci/assert-joined.sh sister@example.test
  bash scripts/ci/timing.sh mark "assert-joined after STORY-091"
  # 067 needs a fresh, unjoined sister: this seed wipes everything, including the account 091 just created.
  seed_invites
  set_identity sister
  run_flow "STORY-067-accept-invite" -e "INVITE_LINK=${INVITE_LINK}" -e "USED_INVITE_LINK=${USED_INVITE_LINK}"
  run_flow "STORY-085-google-signin"
  # The lock flows need a device credential: PIN 1234, removed again here and by restore_state.
  adb shell locksettings set-pin 1234
  run_flow "STORY-078-app-lock"
  adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
}
reseed_under_18() {
  seed_s3 seed-unconfirmed
  set_identity sister
}
group_about_you() {
  local -x FLOW_TIMEOUT=240
  seed_s3 seed-unconfirmed
  set_identity sister
  run_flow "STORY-100-about-you"
  seed_s3 seed-unconfirmed # the first flow confirmed her age: this one needs the gate closed again
  set_identity sister
  # this flow deletes the account: a retry needs it seeded again, or it can never pass (job 158454914080)
  RETRY_SEED=reseed_under_18 run_flow "STORY-100-under-18"
}
group_a7_upload() { s5a7_checks; }
# STORY-001: the phone's text size changes while a report is being added and the app is in front, as the quick settings do it. The screen must not be made anew (an upload in progress and typed words would be
# lost) and JavaScript must learn the new size: with plugins/with-font-scale.ts alone it would hear of it only when the app comes back to the front, so a resume in between would hide that fault and is counted too.
s001_events() { # $1: wm_on_create_called or wm_on_resume_called; how often since the log was cleared
  adb logcat -b events -d | grep -c "$1.*${APP_ID}\.MainActivity" || true
}
s001_scale() { # $1: the text size. Counted before the next flow: a retry after a lost driver brings the app back to the front itself, which is a resume that the text size did not cause
  local event rc=0
  adb logcat -b events -c
  adb shell settings put system font_scale "$1"
  [ "$(adb shell settings get system font_scale | tr -d '\r')" = "$1" ] || { echo "::error title=Text size not set::asked for '$1'"; return 1; }
  sleep 3
  for event in wm_on_create_called wm_on_resume_called; do
    [ "$(s001_events "${event}")" -eq 0 ] || { echo "::error title=The text size change re-opened the screen::${event} after font_scale $1"; rc=1; }
  done
  return "${rc}"
}
s001_text_size() {
  local failed="" event
  a7_seed seed-upload-roles
  adb shell settings put system font_scale 1.0
  adb logcat -b events -c
  # every later step goes on from the form this one leaves open
  run_flow "STORY-001-text-size-open" -e "WHO=${WHO}" -e "PERSON_ID=${PERSON_ID}" -e "FILE=fhr-fixture-report.pdf" || { echo "::error title=STORY-001 text size checks failed::the form could not be filled"; return 1; }
  # one of each must be counted here, so that a tag that is not in the log cannot pass for "did not happen"
  for event in wm_on_create_called wm_on_resume_called; do
    [ "$(s001_events "${event}")" -ge 1 ] || failed="${failed} no-${event}-seen"
  done
  s001_scale 2.0 || failed="${failed} change-to-2.0"
  run_flow "STORY-001-text-size-kept" || failed="${failed} words-lost-at-2.0"
  bash scripts/ci/assert-secure-windows.sh 1 || failed="${failed} not-secure-at-2.0"
  s001_scale 1.0 || failed="${failed} change-to-1.0"
  run_flow "STORY-001-text-size-kept" || failed="${failed} words-lost-at-1.0"
  s001_scale 2.0 || failed="${failed} second-change-to-2.0"
  run_flow "STORY-001-text-size-large" || failed="${failed} layout-at-2.0"
  s001_scale 1.0 || failed="${failed} second-change-to-1.0"
  run_flow "STORY-001-text-size-normal" || failed="${failed} layout-at-1.0"
  # Calm, on from there. Its page fills an area that scrolls only at large text, so a wrong height would hide the end of the page.
  if run_flow "STORY-001-text-size-calm-open"; then
    s001_scale 2.0 || failed="${failed} calm-change-to-2.0"
    run_flow "STORY-001-text-size-calm-large" || failed="${failed} calm-layout-at-2.0"
    s001_scale 1.0 || failed="${failed} calm-change-to-1.0"
    run_flow "STORY-001-text-size-calm-normal" || failed="${failed} calm-layout-at-1.0"
  else
    failed="${failed} calm-not-open"
  fi
  bash scripts/ci/timing.sh mark "STORY-001 text size checks"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-001 text size checks failed::${failed}"
    return 1
  fi
}
group_text_size() { local -x FLOW_TIMEOUT=240; a7_prepare; s001_text_size; } # after a7_upload in the same part, or alone
group_a7_instrumented() { s5a7_instrumented_checks; }
# STORY-111: the three pictures of docs/INSTALL_GUIDE.md (screens that are not behind FLAG_SECURE), taken by its driver into ${MAESTRO_OUT}/screens/guide; also keeps their flow from going stale.
group_guide_pictures() {
  local -x FLOW_TIMEOUT=240
  export MAESTRO_OUT PKG="${APP_ID}"
  sh e2e/mobile/STORY-111-guide-pictures.sh
}
# S5-A8 (suggestions) and S5-A9 (duplicates) use the picker: a7_prepare does the pushes and the one warm-up pick from Downloads that the upload flows did before them when all ran on one emulator.
group_a8_suggestions() { a7_prepare; s5a8_checks; }
group_a9_duplicates() { a7_prepare; s5a9_checks; }
# S5-A12 (the values of a report are saved, STORY-108): the save-values driver, e2e/mobile/STORY-108-save-values.sh; only the environment around it is here. It adds through the picker too.
s5a12_checks() {
  local failed="" ashim mshim dname
  if [ ! -f e2e/mobile/STORY-108-save-values.sh ] || [ ! -f apps/mobile/src/upload/ValueLines.tsx ]; then
    echo "::notice title=S5-A12 flow skipped::the driver or the value lines are not in this tree; nothing to run."
    return 0
  fi
  local -x FLOW_TIMEOUT=240
  ashim="$(a7_adb_shim)"; mshim="$(a7_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)" PKG="${APP_ID}"
  export PSQL="psql ${SUPABASE_DB_URL}"
  rm -f "${MAESTRO_OUT}/a7-driver-failed.txt"
  echo "--- STORY-108-save-values.sh (Standard, then Calm at font scale 2.0)"
  PATH="${ashim}:${mshim}:${PATH}" sh e2e/mobile/STORY-108-save-values.sh || failed="save-values-script"
  if [ -r "${MAESTRO_OUT}/a7-driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/a7-driver-failed.txt"
  fi
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  adb shell rm -f /sdcard/Download/fhr-fixture-values.pdf > /dev/null 2>&1 || true
  bash scripts/ci/timing.sh mark "S5-A12 flow and device checks"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-A12 checks failed::${failed}"
    return 1
  fi
}
group_a12_save_values() { a7_prepare; s5a12_checks; }
# STORY-117 (values the app is sure of go into the chart without a check): the driver e2e/mobile/STORY-117-auto-accept.sh; only the environment around it is here. It adds through the picker too.
s117_checks() {
  local failed="" ashim mshim dname
  local -x FLOW_TIMEOUT=600 # one flow adds a report and corrects a value: past 360 s at font scale 1.0 (run 51735556961, exit 124 at its last save)
  ashim="$(a7_adb_shim)"; mshim="$(a7_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)" PKG="${APP_ID}"
  export PSQL="psql ${SUPABASE_DB_URL}"
  rm -f "${MAESTRO_OUT}/a7-driver-failed.txt"
  echo "--- STORY-117-auto-accept.sh (Standard, then Calm at font scale 2.0)"
  PATH="${ashim}:${mshim}:${PATH}" sh e2e/mobile/STORY-117-auto-accept.sh || failed="auto-accept-script"
  if [ -r "${MAESTRO_OUT}/a7-driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/a7-driver-failed.txt"
  fi
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  adb shell rm -f /sdcard/Download/fhr-fixture-values.pdf > /dev/null 2>&1 || true
  bash scripts/ci/timing.sh mark "STORY-117 flow and device checks"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-117 checks failed::${failed}"
    return 1
  fi
}
group_a117_auto_accept() { a7_prepare; s117_checks; }
group_error_boundary() {
  local -x FLOW_TIMEOUT=240
  # STORY-096 (S5-0b): the crash proof runs on every run, although the flow is tagged nightly (the tag is not used here). The logcat proof follows it
  # (M-86-1). The buffer is cleared and enlarged first so only this flow's lines are in it. Owner: an account that has done FS-1.
  seed_s3 seed-owner-family
  adb logcat -G 16M > /dev/null 2>&1 || true
  adb logcat -c
  run_flow "STORY-096-error-boundary"
  logcat_proof
  # S5-B5 DS-16 (skipped with a notice until the app has a share handler)
  ds16_share_while_step_due || exit 1
}
group_account_rights() { # STORY-088 as the owner (refused, nothing is deleted), STORY-087 download my data, then STORY-088 delete my account: that one removes the account, so it runs last
  local -x FLOW_TIMEOUT=240
  seed_s3 seed-owner-family
  run_flow "STORY-088-delete-owner"
  seed_s3 seed-account-rights
  bash scripts/ci/check-saved-export.sh clean
  run_flow "STORY-087-export"
  # AC10: first a person with no corrections (an empty list), then the same download once there are some
  local expected="${RUNNER_TEMP:-/tmp}/export-corrections.json"
  echo '[]' > "${expected}"
  bash scripts/ci/check-saved-export.sh "${expected}"
  node e2e/support/export-corrections.ts "${expected}"
  adb shell pm clear com.google.android.documentsui > /dev/null 2>&1 || true # the picker opens as it did the first time
  run_flow "STORY-087-export"
  bash scripts/ci/check-saved-export.sh "${expected}"
  rm -f "${expected}"
  run_flow "STORY-088-delete-account"
}
group_emergency() { s5b3_checks; }
# 240 s as in the other groups. With the default of 120 s, STORY-110-agree-again (108 to 112 s in every run, and Maestro needs some 8 s more to start) was killed at the limit
# in jobs 160117727156 (after its last step had passed) and 160119156646; STORY-026 and STORY-027 take up to 107 and 102 s.
group_trends() { local -x FLOW_TIMEOUT=240; s5b7_checks; s110_checks; }
# STORY-102 AC6, AC17: the phone's light or dark is switched with adb between flows that never relaunch the app. The command answers "Night mode: yes|no", which is read back.
s102_night() {
  adb shell cmd uimode night "$1" > /dev/null
  adb shell cmd uimode night | tr -d '\r' | grep -qx "Night mode: $1" || { echo "::error title=Night mode not set::asked for '$1'"; return 1; }
  sleep 3 # so that a change the app wrongly follows has had time to show before "it did not change" is read
}
# How often the activity was created since the events log was cleared. The caller first needs one to be counted, so that a tag that is not there cannot pass for "not recreated".
s102_creates() { adb logcat -b events -d | grep -c "wm_on_create_called.*${APP_ID}\.MainActivity" || true; }
s102_step() { # $1: a label, the rest: a command. Failures are collected in s102_failed; the later steps still run.
  local label="$1"; shift
  "$@" || s102_failed="${s102_failed} ${label}"
}
s102_reads() { run_flow "STORY-102-open-state" -e "EXPECT=$1"; }
s102_choose() { run_flow "STORY-102-live-look" -e "MODE=$1" -e "EXPECT=$2"; }
s102_live() {
  local s102_failed="" scale
  if [ ! -f apps/mobile/src/appearance.tsx ] || [ ! -f e2e/mobile/STORY-102-live-form.yaml ]; then
    echo "::error title=STORY-102 live checks cannot run::apps/mobile/src/appearance.tsx or e2e/mobile/STORY-102-live-form.yaml is missing."
    return 1
  fi
  for scale in 1.0 2.0; do
    seed_b seed-emergency-alone
    s102_step "night-no-${scale}" s102_night no
    adb shell settings put system font_scale "${scale}"
    adb logcat -b events -c
    s102_step "form-${scale}" run_flow "STORY-102-live-form"
    [ "$(s102_creates)" -ge 1 ] || s102_failed="${s102_failed} no-create-event-seen-${scale}"
    adb logcat -b events -c
    # same as device: the phone turns dark while the form is open
    s102_step "night-yes-${scale}" s102_night yes
    s102_step "follows-dark-${scale}" s102_reads green-system-dark
    s102_step "form-kept-device-${scale}" run_flow "STORY-102-live-field"
    # Light ignores the phone, which is dark now and then changes twice
    s102_step "light-${scale}" s102_choose light green-light-light
    s102_step "night-no-${scale}" s102_night no
    s102_step "light-ignores-light-${scale}" s102_reads green-light-light
    s102_step "night-yes-${scale}" s102_night yes
    s102_step "light-ignores-dark-${scale}" s102_reads green-light-light
    s102_step "form-kept-mode-${scale}" run_flow "STORY-102-live-form-again"
    # back to "same as device" after a forced mode: it must read the phone as it is now, and follow it again
    s102_step "system-again-${scale}" s102_choose system green-system-dark
    s102_step "night-no-${scale}" s102_night no
    s102_step "follows-light-${scale}" s102_reads green-system-light
    s102_step "dark-${scale}" s102_choose dark green-dark-dark
    s102_step "night-yes-${scale}" s102_night yes
    s102_step "dark-ignores-dark-${scale}" s102_reads green-dark-dark
    s102_step "night-no-${scale}" s102_night no
    s102_step "dark-ignores-light-${scale}" s102_reads green-dark-dark
    [ "$(s102_creates)" -eq 0 ] || s102_failed="${s102_failed} activity-recreated-${scale}"
  done
  adb shell settings put system font_scale 1.0
  seed_s3 seed-calm-family
  s102_step "calm-night-no" s102_night no
  s102_step "calm" run_flow "STORY-102-live-calm" -e "MODE=system" -e "EXPECT=green-system-light"
  s102_step "calm-night-yes" s102_night yes
  s102_step "calm-follows-dark" s102_reads green-system-dark
  s102_step "calm-night-no" s102_night no
  s102_step "calm-follows-light" s102_reads green-system-light
  bash scripts/ci/timing.sh mark "STORY-102 live checks"
  if [ -n "${s102_failed}" ]; then
    echo "::error title=STORY-102 checks failed::${s102_failed}"
    return 1
  fi
}
# Security (layout C): the phone turns dark and light again with a report page open, over a report (2 windows) and over a chart (3), while the app's mode is "Same as device" (the default after the flow's
# clearState sign-in). Every window of the app stays FLAG_SECURE; too few windows fails (assert-secure-windows.sh). Then the app is shown to have followed the phone, and one cold start reads the dark colours.
s102_secure_switch() { # $1: a label, $2: the flow that leaves the page open, $3: how many windows that state has
  run_flow "$2" -e "HDL_ID=${HDL_ID}" || return 1
  local night
  for night in "" yes no yes; do
    [ -z "${night}" ] || s102_night "${night}" || return 1
    echo "secure windows, $1, phone switched to: ${night:-nothing yet (light)}"
    bash scripts/ci/assert-secure-windows.sh "$3" || return 1
  done
  run_flow "STORY-102-secure-followed" -e "EXPECT=green-system-dark"
}
s102_secure() {
  local s102_failed="" HDL_ID=""
  s015_seed node e2e/support/seed-review.ts seed-review
  s102_step "secure-night-no" s102_night no
  s102_step "secure-report" s102_secure_switch "report page over a report" "STORY-015-secure-report" 2
  s102_step "secure-night-no" s102_night no
  s102_step "secure-chart" s102_secure_switch "report page over a chart" "STORY-015-secure-chart" 3
  s102_step "cold-start-dark" run_flow "STORY-102-cold-start" -e "EXPECT=green-system-dark"
  s102_step "secure-night-no" s102_night no
  if [ -n "${s102_failed}" ]; then
    echo "::error title=Secure window after a dark mode switch::${s102_failed}"
    return 1
  fi
}
group_appearance() { # STORY-102: the live checks on every run; on nightly runs also colours and mode, then the night-mode and cold-start matrix (the driver runs those flows).
  local -x FLOW_TIMEOUT=240
  local rc102=0
  s102_live || rc102=1
  s102_secure || rc102=1
  if [ "${RUN_NIGHTLY:-}" = "1" ]; then
    seed_s3 seed-owner-family # the owner, and sister as the second account
    set_identity owner
    STANDIN_URL="${STANDIN_URL:-}" sh e2e/mobile/STORY-102-appearance.sh || { echo "::error title=Flows failed::STORY-102-appearance"; exit 1; }
    adb shell cmd uimode night no > /dev/null 2>&1 || true
  fi
  return "${rc102}"
}
group_value_rows() { # STORY-107 AC7, AC10. Skipped with a notice until the range line is in the tree.
  local -x FLOW_TIMEOUT=240
  if [ ! -f apps/mobile/src/RangeLine.tsx ]; then
    echo "::notice title=STORY-107 flow skipped::apps/mobile/src/RangeLine.tsx is not in this tree; nothing to run."
    return 0
  fi
  seed_b seed-trends
  run_flow "STORY-107-value-rows"
}
group_update_check() { local -x FLOW_TIMEOUT=240; s089_checks; }
# STORY-134: the page that checks a whole report, and a value the app missed. Every case runs even when an earlier one failed. The Calm case is the same flow: its tab and its sizes are others.
seed_check() { # $1: a command of e2e/support/seed-check-flows.ts
  local k v
  stop_app
  unset CHECK_DOC_ID CHECK_CHOL_ID CHECK_HDL_ID CHECK_OWN_ID # an id of the seed before must not be passed for this one
  while IFS='=' read -r k v; do case "$k" in CHECK_*_ID) export "$k=$v" ;; esac; done < <(node e2e/support/seed-check-flows.ts "$1")
  for k in CHECK_DOC_ID CHECK_CHOL_ID CHECK_HDL_ID CHECK_OWN_ID; do [ -n "${!k:-}" ] || { echo "::error title=STORY-134 seed::$1 did not print ${k}"; return 1; }; done
  # written out, so that scripts/ci/flow-env.test.mjs can read which names the flows get
  CHECK_ARGS=(-e "DOC_ID=${CHECK_DOC_ID}" -e "CHOL_ID=${CHECK_CHOL_ID}" -e "HDL_ID=${CHECK_HDL_ID}" -e "OWN_ID=${CHECK_OWN_ID}")
}
s134_checks() {
  local failed="" CHECK_ARGS=()
  if [ ! -f apps/mobile/src/review/check/CheckPage.tsx ]; then
    echo "::notice title=STORY-134 flows skipped::apps/mobile/src/review/check/CheckPage.tsx is not in this tree; nothing to run."
    return 0
  fi
  seed_check seed-check-report && run_flow "STORY-134-check-report" "${CHECK_ARGS[@]}" || failed="${failed} check-report"
  seed_check seed-check-report-calm && run_flow "STORY-134-check-report" "${CHECK_ARGS[@]}" || failed="${failed} check-report-calm"
  seed_check seed-check-report && run_flow "STORY-134-missing-value" "${CHECK_ARGS[@]}" || failed="${failed} missing-value"
  adb shell locksettings set-pin 1234
  seed_check seed-check-report && run_flow "STORY-134-check-lock" "${CHECK_ARGS[@]}" || failed="${failed} check-lock"
  adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
  bash scripts/ci/timing.sh mark "STORY-134 flows"
  if [ -n "${failed}" ]; then
    echo "::error title=STORY-134 checks failed::${failed}"
    return 1
  fi
}
group_check_report() { local -x FLOW_TIMEOUT=600; s134_checks; }
group_check_notices() { local -x FLOW_TIMEOUT=240; s154_checks; }
group_values_to_check() { local -x FLOW_TIMEOUT=240; s5a11_checks; }
group_corrections() { local -x FLOW_TIMEOUT=360; s114_checks; }
group_corrections_rest() { local -x FLOW_TIMEOUT=360; s114_rest; }
group_reports() {
  local -x FLOW_TIMEOUT=240
  # S5-B9 (STORY-025, STORY-057, STORY-071): Reports timeline, report screen, report rows in Activity. Seeds: e2e/support/seed-s5b.ts (seed_b exports the ids they print).
  if [ -f e2e/mobile/STORY-025-timeline.yaml ]; then
    seed_b seed-reports
    run_flow "STORY-025-timeline"
    seed_b seed-reports
    run_flow "STORY-057-report-screen"
    seed_b seed-reports-activity
    run_flow "STORY-071-activity-reports"
  fi
}
group_source_links() { local -x FLOW_TIMEOUT=480; s015_checks; }
group_source_links_font200() { local -x FLOW_TIMEOUT=480; s015_font200_checks; }
group_whose_reports() {
  local -x FLOW_TIMEOUT=240
  # S5-B4 (STORY-058, "Whose reports?"): on every run while the flow is in the tree (the nightly tag is not used here). The flow signs in as brother itself (the identity link), so no set_identity. It goes
  # offline in the middle, so flight mode is switched off again afterwards whatever the result.
  if [ -f e2e/mobile/STORY-058-whose-reports.yaml ] && [ -f e2e/support/seed-person-choice.ts ]; then
    seed_person_choice seed-family-people
    rc058=0
    run_flow "STORY-058-whose-reports" || rc058=$?
    adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
    [ "${rc058}" -eq 0 ] || exit "${rc058}"
  fi
}
group_nightly_slice3() {
  local -x FLOW_TIMEOUT=240
  if [ "${RUN_NIGHTLY:-}" = "1" ]; then
    seed_s3 seed-owner-family
    run_flow "STORY-062-transfer-ownership"
    seed_s3 seed-owner-family
    run_flow "STORY-064-add-managed-profile"
    seed_s3 seed-owner-family
    run_flow "STORY-092-parental-consent"
    seed_s3 seed-activity
    run_flow "STORY-071-activity-log"
    seed_handover
    set_identity sister
    run_flow "STORY-065-handover" -e "HANDOVER_LINK=${HANDOVER_LINK}"
    seed_handover
    set_identity sister
    run_flow "STORY-065-handover-under-18" -e "HANDOVER_LINK=${HANDOVER_LINK}"
  fi
  bash scripts/ci/timing.sh mark "slice 3 flows"
}
group_nightly_lock5() {
  local -x FLOW_TIMEOUT=240
  if [ "${RUN_NIGHTLY:-}" = "1" ]; then
    # The 5-minute lock flow runs last, so it can never starve the slice 3 flows. It waits 4 min and then 5 min 5 s on the device clock, so it
    # needs about 10.5 min: CI run 50599074402 killed it at the old 420 s. 720 s leaves margin. It signs in itself (clearState), so sister
    # only has to be a joined member: the slice 3 seeds wiped her.
    # The flows before it leave the stand-in on another person (run 50614466440 signed in as the handover joiner and met invite-only):
    # point it back at sister, the member seed_joined makes.
    seed_joined
    set_identity sister
    adb shell locksettings set-pin 1234
    FLOW_TIMEOUT=720 run_flow "STORY-078-lock-after-5-min"
    adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
  fi
}
# The six flows no job ran before (qa-lead, 23 Dec 2026). Every flow of a group runs even when an earlier one failed, so one run shows every fault; the group then fails.
unrun_done() {
  if [ -n "${failed_unrun}" ]; then echo "::error title=Flows failed::${failed_unrun}"; exit 1; fi
}
group_calm_first_run() {
  local -x FLOW_TIMEOUT=300
  failed_unrun=""
  seed_s3 seed-unchosen-look # STORY-072: joined, "About you" not done, look not chosen
  set_identity sister
  run_flow "STORY-072-calm-mode-setup" || failed_unrun="${failed_unrun} STORY-072-calm-mode-setup"
  seed_s3 seed-calm-family # STORY-073: sister is in Calm; the flow changes no data, so one seed serves both font sizes
  set_identity sister
  run_flow "STORY-073-calm-shell" || failed_unrun="${failed_unrun} STORY-073-calm-shell"
  adb shell settings put system font_scale 2.0 # STORY-073 AC3: the same assertions at the largest system font (restore_state puts 1.0 back if this dies)
  run_flow "STORY-073-calm-shell" || failed_unrun="${failed_unrun} STORY-073-calm-shell@font2.0"
  adb shell settings put system font_scale 1.0
  unrun_done
}
group_disclaimer() {
  local -x FLOW_TIMEOUT=300
  failed_unrun=""
  local since
  stop_app
  node e2e/support/seed-disclaimer.ts seed-disclaimer-unacknowledged
  set_identity sister
  since="$(node e2e/support/seed-unrun-flows.ts db-now)"
  run_flow "STORY-090-disclaimer-onboarding" || failed_unrun="${failed_unrun} STORY-090-disclaimer-onboarding" # every run
  node e2e/support/seed-unrun-flows.ts check-ack "${since}" || failed_unrun="${failed_unrun} STORY-090-onboarding-server-record"
  if [ "${RUN_NIGHTLY:-}" = "1" ]; then
    stop_app
    node e2e/support/seed-disclaimer.ts seed-disclaimer-unacknowledged
    set_identity sister
    since="$(node e2e/support/seed-unrun-flows.ts db-now)"
    run_flow "STORY-090-disclaimer-offline" || failed_unrun="${failed_unrun} STORY-090-disclaimer-offline"
    adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
    node e2e/support/seed-unrun-flows.ts check-ack "${since}" || failed_unrun="${failed_unrun} STORY-090-offline-server-record"
  fi
  unrun_done
}
group_family_exits() {
  local -x FLOW_TIMEOUT=240
  failed_unrun=""
  stop_app
  node e2e/support/seed-unrun-flows.ts seed-leave-family
  set_identity sister
  run_flow "STORY-068-leave-group" || failed_unrun="${failed_unrun} STORY-068-leave-group"
  stop_app
  node e2e/support/seed-unrun-flows.ts seed-family-managed
  set_identity owner
  run_flow "STORY-101-withdraw-consent" || failed_unrun="${failed_unrun} STORY-101-withdraw-consent"
  unrun_done
}
group_design() {
  local -x FLOW_TIMEOUT=120
  # Design screenshots (readable screens and the blank FLAG_SECURE shots) only on request: the label design-screenshots on a PR, a manual
  # run with the box ticked, or the nightly (ci.yml sets DESIGN_SCREENS=1). They added about 2.5 min to the PR run.
  if [ "${DESIGN_SCREENS:-}" = "1" ]; then
    # Design evidence, not a test: screenshots of the synthetic home screen for the design review
    # (light, dark, 200% font). They hold no data. Failures here never fail the job. They are taken only
    # if the device really is in English, so no file is ever labelled English when it is not.
    en_locale="$(current_locale)"
    # The readable screens (sign-in, invite, consent), three variants; settings are restored after each. Never fails the job.
    # This seeds the database, so the pseudo boot re-seeds member sister (it does).
    if [ "${en_locale}" = "en-rUS" ] \
      || { [ -z "${en_locale}" ] && [[ "$(adb shell getprop ro.product.locale | tr -d '\r')" == en-US* ]]; }; then
      {
        design_screens "scale1-light"
        adb shell settings put system font_scale 2.0; design_screens "scale2-light"; adb shell settings put system font_scale 1.0
        adb shell cmd uimode night yes; design_screens "scale1-dark"; adb shell cmd uimode night no
      } || echo "::warning title=Design screens failed::the design screenshot step failed; the job is not affected."
      adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
      adb shell cmd uimode night no > /dev/null 2>&1 || true
    fi
    if [ "${en_locale}" = "en-rUS" ] \
      || { [ -z "${en_locale}" ] && [[ "$(adb shell getprop ro.product.locale | tr -d '\r')" == en-US* ]]; }; then
      {
        relaunch; shoot_secure "secure-home-light"
        adb shell cmd uimode night yes; relaunch; shoot_secure "secure-home-dark"
        adb shell settings put system font_scale 2.0; relaunch; shoot_secure "secure-home-dark-font200"
        adb shell cmd uimode night no; relaunch; shoot_secure "secure-home-light-font200"
      } || true
      adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
      adb shell cmd uimode night no > /dev/null 2>&1 || true
    else
      echo "::warning title=English screenshots skipped::the device locale is '${en_locale:-not reported}', not en-US."
    fi
    # Font-scale flows (STORY-068, 087, 090): checks, so a failure fails the job. Also run by the nightly (DESIGN_SCREENS is 1 there).
    font_scale_shots
  else
    echo "design screenshots not requested (DESIGN_SCREENS is not 1)"
  fi
  bash scripts/ci/timing.sh mark "design screenshots"
}
group_offline_start() { local -x FLOW_TIMEOUT=240; s028_offline_start; } # THROWAWAY: the new flow alone
. scripts/ci/measure.sh # THROWAWAY
group_boot_pseudo() { echo "boot_pseudo is an emulator boot of its own (run-maestro.sh pseudo): ci.yml starts it, nothing to do in this one"; }
group_boot_engines() { echo "boot_engines is an emulator boot of its own (run-engines-selftest.sh): ci.yml starts it, nothing to do in this one"; }

if [ "${MODE}" = "english" ]; then
  # ANDROID_GROUPS (android-flows.yml driver mode) wins over ANDROID_PART (the matrix of ci.yml). With neither, every group runs, part by part.
  groups="${ANDROID_GROUPS:-$(android_part_groups "${ANDROID_PART:-all}")}"
  [ -n "${groups// /}" ] || { echo "::error::no Android group to run (ANDROID_PART='${ANDROID_PART:-}')"; exit 2; }
  for g in ${groups}; do
    declare -F "group_${g}" > /dev/null || { echo "::error::no group_${g} in run-maestro.sh"; exit 2; }
  done
  # every group runs even when one fails; the part then ends red and names them (scripts/ci/run-groups.sh)
  # shellcheck disable=SC2086
  run_groups ${groups}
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
  warm_up_driver # the warm-up at the top ran before the reboot, which killed the driver it started
  sleep 10 # settle time for Maestro's on-device driver (run 50501125931 died in 3 s without it)
  # The flow signs in as sister, so she must be a joined member (the English boot ends with her joined; this re-seeds in case
  # anything reset the database in between).
  # The stand-in identity is set here too, so 093 never depends on what the English boot left behind.
  if ! { set_identity sister && seed_joined; }; then
    quarantine_result="FAIL (HARNESS): could not set the identity or seed member sister"
  elif run_flow "STORY-093-pseudo-locale"; then
    quarantine_result="PASS"
    # A pass after a start-retry is a pass, but it must not count towards the 10 clean runs that un-quarantine this flow.
    case "${START_RETRIES}" in *STORY-093-pseudo-locale*) quarantine_result="PASS (after a Maestro start-retry: NOT a clean run, do not count)" ;; esac
  elif grep -q "Assertion" "${MAESTRO_OUT}/STORY-093-pseudo-locale.xml" 2> /dev/null; then
    quarantine_result="FAIL (FLOW)"
    echo "::warning title=Pseudo-locale assertion failed::STORY-093 on Android failed an assertion (not the harness). Open an issue (see issue #3)."
  fi
  if [ "${DESIGN_SCREENS:-}" = "1" ]; then shoot_secure "secure-home-en-XA"; fi
fi
echo "QUARANTINED (issue #3): ${quarantine_result}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf '\n**QUARANTINED (issue #3):** STORY-093 pseudo-locale en-XA on Android: %s\n' "${quarantine_result}" >> "${GITHUB_STEP_SUMMARY}"
fi
exit 0
