#!/usr/bin/env bash
# S5-A7 (STORY-001, STORY-006, STORY-007, security S5-A7 R1 to R8): the Android upload flows and device checks in the `android` job. Sourced by run-maestro.sh (defines functions only; it uses
# run_flow, dump_diagnostics, redact_link_line, APP_ID and MAESTRO_OUT from there). Contract: docs/testing/s5/S5-A7.md. The protected flows and scripts are run as they are: only the
# harness around them is here (env, seed, the shims they need, the kill-mid-job step and the lock-across-the-picker flow, which are ours: e2e/mobile/STORY-001-upload-killed-midjob.yaml and
# STORY-001-lock-across-picker.yaml).

# Hang guard (docs/CI.md, "A failed flow must fail fast"; PR #94 jobs 157769786176 and 157769799079: every flow passed, then the step printed nothing for 27 minutes until the action limit).
# a7_step names the step in the log BEFORE it runs, so a hang names itself; a7_run <seconds> <step name> <command...> does that and runs the command under `timeout` (KILL 10 s later) with stdin from
# /dev/null (a command that reads stdin when it is given no file waits for ever: the cause of that hang was `grep -l PATTERN $(find ...)` with an empty find, which reads the terminal). A command that
# runs out of time prints one ::error with the step name and returns 124, so the caller records the failure and the step goes on or ends with its evidence. adb calls are bounded by adb-bounded.sh.
a7_step() { echo "--- a7 step: $*" >&2; }
a7_run() { # $1: seconds, $2: step name, then the command
  local secs="$1" name="$2" rc=0
  shift 2
  a7_step "${name} (limit ${secs} s)"
  timeout --kill-after=10 "${secs}" "$@" < /dev/null || rc=$?
  if [ "${rc}" -eq 124 ] || [ "${rc}" -eq 137 ]; then echo "::error title=S5-A7 step timed out::${name} did not finish within ${secs} s and was stopped"; rc=124; fi
  return "${rc}"
}

# Each seed of e2e/support/seed-s5a.ts prints NAME=value lines; a7_seed exports the ones the flows need.
a7_seed() {
  local k v out rc=0
  out="$(a7_run "${A7_SEED_TIMEOUT:-120}" "seed $1" node e2e/support/seed-s5a.ts "$1")" || rc=$?
  [ "${rc}" -eq 0 ] || { echo "::error title=S5-A7 seed failed::seed $1 exited ${rc}"; return "${rc}"; }
  while IFS='=' read -r k v; do
    case "$k" in WHO | VIEWER | PERSON_ID | OWNER_PROFILE | PATIENT_A | PATIENT_B | RAVI) export "$k=$v" ;; esac
  done <<< "${out}"
}

# The device scripts read the app's files with `adb shell run-as dev.fhr.app ...`, which needs a debuggable app; the E2E build is a release build. The google_apis emulator image has `su`, so a
# shim `adb` first in PATH turns `shell|exec-out run-as <pkg> <args>` into the same command as root inside /data/data/<pkg> (the real run-as is the fallback). The scripts are not changed.
a7_adb_shim() {
  local real dir bt
  real="$(command -v adb)"
  dir="${RUNNER_TEMP:-/tmp}/a7-adb-shim"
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
if [ "$1" = push ]; then
  "$real" "$@"; rc=$?
  # a file pushed under /sdcard is not always in the media index when the system picker lists it: ask for a scan
  for a in "$@"; do case "$a" in /sdcard/*) "$real" shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://$a" > /dev/null 2>&1 ;; esac; done
  # the system picker (DocumentsUI) is the one the app uses for photos too (getDocumentAsync with image types), and it opens in the folder of the last pick: Downloads. The flows pick the photos by name
  # there (run on 32001e5: "Images in Downloads", "No items"; the photos were only in /sdcard/Pictures). So every photo pushed to /sdcard/Pictures is mirrored to /sdcard/Download, and scanned.
  case "$*" in
    *" /sdcard/Pictures/fhr-photo-"*)
      for a in "$@"; do case "$a" in /sdcard/Pictures/fhr-photo-*)
        "$real" shell cp "$a" "/sdcard/Download/$(basename "$a")" > /dev/null 2>&1
        "$real" shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/$(basename "$a")" > /dev/null 2>&1 ;; esac; done ;;
  esac
  "$real" shell content call --uri content://media/external_primary/file --method scan_volume --arg external_primary > /dev/null 2>&1
  exit "$rc"
fi
exec "$real" "$@"
SHIM
  sed -i "s|__REAL_ADB__|${real}|" "${dir}/adb"
  chmod +x "${dir}/adb"
  echo "${dir}"
}

# A `maestro` shim for the driver script (STORY-001-upload.sh calls `maestro test` itself): it adds JUnit output and --debug-output, and on a failure runs dump_diagnostics
# (exported by a7_prepare), so a failure shows where the flow stopped. A call that already has --debug-output passes through.
a7_maestro_shim() {
  local real dir
  real="$(command -v maestro)"
  dir="${RUNNER_TEMP:-/tmp}/a7-maestro-shim"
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
[ -n "${FHR_KEEP_LOGCAT:-}" ] || "${ADB_REAL:-adb}" logcat -c > /dev/null 2>&1 || true # so the codes printed below are this flow's; a driver that records the log as a stream keeps it
timeout "${FLOW_TIMEOUT:-240}" "${real}" test --format junit --output "${MAESTRO_OUT}/${name}.xml" --debug-output "${MAESTRO_OUT}/${name}-debug" "$@" || rc=$?
# `sh` does not pass exported bash functions on, so the shim cannot call dump_diagnostics: it records the failed flow, and s5a7_checks dumps the diagnostics when the driver script has returned
if [ "${rc}" -ne 0 ]; then
  echo "${name}" >> "${MAESTRO_OUT}/a7-driver-failed.txt"; echo "::error title=Flow failed in a driver script::${name} (maestro exit ${rc})"
  bash "${FHR_REPO_ROOT}/scripts/ci/failed-flow-snapshot.sh" "${name}" || true # now, before the driver's next flow
fi
# the app's code-only upload_* log tokens after each flow of the driver script (so a failed save shows which step failed)
echo "--- upload_* codes of the app after ${name}"; bash "${FHR_REPO_ROOT}/scripts/ci/print-app-codes.sh" 'upload_[a-z0-9_]+'
exit "${rc}"
SHIM
  sed -i "s|__REAL_MAESTRO__|${real}|" "${dir}/maestro"
  chmod +x "${dir}/maestro"
  echo "${dir}"
}

# The sizes line of STORY-006-optimise: "Made smaller: <size> to <size>." with MB (one decimal) or KB. The harness cannot know the stored size before the flow runs, so the pattern fixes the words
# and the shape of both sizes and leaves the numbers to the app; the flow asserts the line before saving, from the fixture of fx21 (about 472 KB).
a7_sizes_regex() { printf '%s' 'Made smaller: [0-9.,]+ (KB|MB) to [0-9.,]+ (KB|MB)\.'; }

# Which line the STORY-006 flow saw on the fx21 scan (fixtures/reports/fx21-scanned-pdf-no-text-layer): "Made smaller" (upload-made-smaller) or "saved as it was" (upload-not-optimised). The flow accepts both
# (amend-006-optimise-either), so a pass does not say which. Maestro keeps commands-*.json of its last runs under ~/.maestro/tests; the one of the STORY-006 flow is the newest that names both ids.
# Prints ids, statuses and kinds only. Evidence for amend-a7-optimise-must-shrink.mjs; it never fails the job.
a7_log_optimise_branch() {
  local cj
  a7_step "optimise branch of STORY-006 (looks in the Maestro commands files)"
  # `grep -l PATTERN` with no file reads stdin: with an empty find it waited for ever (the hang of PR #94, jobs 157769786176 and 157769799079). xargs -r runs grep only when find found files, and stdin is /dev/null.
  cj="$(find "${HOME}/.maestro/tests" "${MAESTRO_OUT}" -name 'commands-*.json' -print0 2> /dev/null | timeout 60 xargs -0 -r grep -l 'upload-not-optimised' < /dev/null 2> /dev/null | xargs -r ls -t 2> /dev/null | head -n 1)"
  echo "--- STORY-006 optimise branch (fixture fx21-scanned-pdf-no-text-layer): commands file ${cj:-none}"
  if [ -z "${cj}" ] || ! command -v jq > /dev/null 2>&1; then echo "optimise-branch: unknown (no commands file or no jq)"; return 0; fi
  timeout 30 jq -r '.[] | (.command | tostring) as $c | select($c | test("upload-(made-smaller|not-optimised)")) | "\(.metadata.status // "?") \(.command | keys[0]) \(if ($c | test("upload-not-optimised")) then "upload-not-optimised" else "upload-made-smaller" end)"' "${cj}" < /dev/null 2> /dev/null | sort | uniq -c
  if timeout 30 jq -e '[.[] | select((.command | tostring | test("upload-not-optimised")) and (.command | keys[0] | test("assert")) and .metadata.status == "COMPLETED")] | length > 0' "${cj}" < /dev/null > /dev/null 2>&1; then
    echo "optimise-branch: NOT-OPTIMISED (fx21 was saved as it was)"
  else
    echo "optimise-branch: MADE-SMALLER (or not determinable from the statuses above)"
  fi
}

# M-A7-2 (security): after a cancel, a refusal and a sign-out nothing of the upload is left in files/inbox or cache/, and every upload screen has FLAG_SECURE while it is up.
# a7_cache_leftovers: files/inbox must be empty; no file in files/inbox or cache/ may have the size of a fixture the harness pushed (an upload copy is a byte-for-byte copy of its fixture); the new files
# in cache/ since the baseline are listed (names and sizes only) as information, because the app's own caches may grow. Prints no file content.
A7_FIXTURE_SIZES=" 6855 471847 6188 497663 423004 165332 "
a7_sizes_in() { # $1: directory under the app's data dir; prints "size name" per file
  PATH="${ashim}:${PATH}" adb shell run-as "${pkg}" ls -lRA "$1" 2> /dev/null | tr -d '\r' | awk '/^-/ {print $5, $NF}'
}
a7_cache_leftovers() { # $1: label, $2: baseline file written by a7_cache_baseline
  local label="$1" base="$2" bad=0 sz n inbox cache new
  inbox="$(a7_sizes_in files/inbox)"; cache="$(a7_sizes_in cache)"
  n="$(printf '%s' "${inbox}" | grep -c . || true)"
  echo "--- ${label}: files/inbox entries ${n}; cache/ files $(printf '%s' "${cache}" | grep -c . || true)"
  [ "${n}" = "0" ] || { echo "FAIL ${label}: files are left in files/inbox"; bad=1; }
  for sz in $(printf '%s\n%s\n' "${inbox}" "${cache}" | awk 'NF {print $1}'); do
    case "${A7_FIXTURE_SIZES}" in *" ${sz} "*) echo "FAIL ${label}: a file of ${sz} bytes (the size of a fixture) is in files/inbox or cache/"; bad=1 ;; esac
  done
  new="$(printf '%s\n' "${cache}" | sort | comm -13 "${base}" - | head -n 20)"
  [ -z "${new}" ] || { echo "information: new in cache/ since before this flow (size name):"; printf '%s\n' "${new}"; }
  return "${bad}"
}
a7_cache_baseline() { a7_sizes_in cache | sort > "${1}"; }
# a7_stage <label> <STAGE> <END> <FILE> [secure]: run STORY-001-upload-stages, then (screen up) the FLAG_SECURE step, then the leftovers check.
# What the window dump says about FLAG_SECURE for the app's window, when the device check failed: the flags line(s) only (no screen content). API 36 prints names (SECURE) or hex (bit 0x2000), not always the word
# the check greps for; this line tells which, so the check can be judged on facts.
a7_secure_probe() { # $1: label
  local out
  a7_step "secure probe (${1})"
  out="$(adb shell dumpsys window windows < /dev/null 2> /dev/null | tr -d '\r' | grep -A40 "${APP_ID}" | grep -o -E ' (fl|pfl|sf)=[^ ]*( [A-Z_]+)*' | head -n 12)"
  printf '%s\n' "${out:-no fl= or sf= text found for ${APP_ID}}" | sed 's/^/  window flags: /'
}
a7_stage() {
  local label="$1" stage="$2" end="$3" file="$4" secure="${5:-}" base="${RUNNER_TEMP:-/tmp}/a7-cache-base.txt"
  a7_step "stage ${label}"
  a7_seed seed-upload-roles || { failed="${failed} stage-${label}-seed"; return 0; }
  a7_cache_baseline "${base}"
  run_flow "STORY-001-upload-stages" -e "WHO=${WHO}" -e "PERSON_ID=${PERSON_ID}" -e "STAGE=${stage}" -e "END=${end}" -e "FILE=${file}" || { failed="${failed} stage-${label}-flow"; return 0; }
  if [ "${secure}" = "secure" ] && [ "${end}" = "stay" ]; then
    PATH="${ashim}:${PATH}" a7_run 120 "device check secure (${label})" sh e2e/mobile/STORY-001-upload-device-checks.sh secure || { failed="${failed} stage-${label}-secure"; a7_secure_probe "${label}"; }
  fi
  # While the person or the pages screen is up, the app HOLDS the copies it was given (that is the job under way: they are removed when the person leaves the flow or the check screen is reached), so
  # "no copy left" is judged where none may be held: after a cancel, a refusal or a sign-out, and on the sheet, the review and the refusal screens (run 157821979222: person and pages "failed" with 1 and 3 copies, by design).
  if [ "${end}" = "stay" ] && { [ "${stage}" = "person" ] || [ "${stage}" = "pages" ]; }; then
    echo "--- ${label}: the copies held while the ${stage} screen is up are expected; judged after the cancel stages"
    return 0
  fi
  a7_cache_leftovers "${label}" "${base}" || failed="${failed} stage-${label}-leftovers"
}

# "Removed" and "kept" pages of fx18 come from its expected.json: only blank pages are removed (STORY-007, 23 Dec 2026), every other page is kept.
a7_page_counts() { # prints REMOVED then KEPT
  node -e '
    const d = JSON.parse(require("fs").readFileSync("fixtures/reports/fx18-cover-summary-blank-removed-digital/expected.json", "utf8"));
    const gone = d.pages.filter((p) => !p.must_keep && p.kind === "blank").length;
    console.log(gone); console.log(d.pages.length - gone);'
}

# R4: the display name of a picked file must not be in the app's log. Counts the canary in the app's own process lines (a failure) and, for information, in the rest of logcat (the system and the
# picker may log names: not ours, and not a failure). Prints counts and pids only, never a line.
a7_canary_check() { # $1: the canary
  local canary="$1" f="${RUNNER_TEMP:-/tmp}/logcat-canary.txt" live pids ours all rc=0
  adb logcat -d -v threadtime > "${f}" 2> /dev/null || true
  live="$(adb shell pidof "${APP_ID}" 2> /dev/null | tr -d '\r' || true)"
  pids="$(logcat_app_pids "${f}" "${live}" | tr '\n' ' ')"
  if [ -z "${pids// /}" ]; then echo "::error title=Canary check could not run::no process id for ${APP_ID}"; rm -f "${f}"; return 2; fi
  # shellcheck disable=SC2086
  ours="$(awk -v pids="$(printf '%s\n' ${pids} | paste -sd, -)" -v c="${canary}" 'BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 } ($3 in ok) && index($0, c) { k++ } END { print k + 0 }' "${f}")"
  all="$(grep -c -F "${canary}" "${f}" || true)"
  echo "canary check (R4): app process id(s) ${pids}; canary lines from the app: ${ours}; in all of logcat (information only): ${all}"
  [ "${ours}" = "0" ] || { echo "::error title=The file name is in the app's log (R4)::${ours} line(s) of the app's process hold the canary file name"; rc=1; }
  rm -f "${f}"
  return "${rc}"
}

# R2.4 and L-A7-3: the instrumented tests of IntakeEngine (apps/mobile/modules/fhr-intake/android/src/androidTest, STORY001CopyIntakeTest) on this emulator. A debug build of the module and its test APK: it takes
# a few minutes, so it runs last. Prints the count of tests, failures and errors from the result files (names of failing tests only, never their messages' contents beyond the assertion text).
# The test APK that android-build made (A7_TEST_APK, ci.yml): install it and run it with `am instrument`, so the part runs no Gradle and downloads no dependency
# (docs/CI.md, "Instrumented tests of the intake module"). Command form: https://developer.android.com/studio/test/command-line, "Run tests with adb", read 24 Dec 2026.
# `am instrument` exits 0 also when a test fails, so only its "OK (n tests)" line passes, with n at least the number of @Test in the sources.
a7_instrumented_prebuilt() {
  local apk="${A7_TEST_APK}" src="${A7_TEST_SOURCES:-apps/mobile/modules/fhr-intake/android/src/androidTest}" pkg out want got rc=0
  echo "--- am instrument of the :fhr-intake test APK (STORY-001.copyIntake)"
  [ -f "${apk}" ] || { echo "::error title=Instrumented tests::no test APK at ${apk}"; return 1; }
  pkg="$(aapt2 dump packagename "${apk}")" && [ -n "${pkg}" ] || { echo "::error title=Instrumented tests::could not read the package name of the test APK"; return 1; }
  want="$(grep -rhE '^[[:space:]]*@Test' "${src}" | wc -l | tr -d ' ')"
  [ "${want}" -gt 0 ] || { echo "::error title=Instrumented tests::no @Test found under ${src}"; return 1; }
  adb install -r -t "${apk}" || { echo "::error title=Instrumented tests::the test APK did not install"; return 1; }
  # the adb shim of adb-bounded.sh limits a shell call to 45 s by default: this one runs every test
  out="$(ADB_CALL_TIMEOUT="${A7_INSTRUMENT_TIMEOUT:-600}" a7_run "${A7_INSTRUMENT_TIMEOUT:-600}" "am instrument" adb shell am instrument -w "${pkg}/androidx.test.runner.AndroidJUnitRunner")" || rc=$?
  printf '%s\n' "${out}" | tr -d '\r' | tail -n 80
  adb uninstall "${pkg}" > /dev/null 2>&1 || true
  got="$(printf '%s\n' "${out}" | tr -d '\r' | sed -nE 's/^OK \(([0-9]+) tests?\)$/\1/p' | tail -n 1)"
  if [ "${rc}" -ne 0 ] || [ -z "${got}" ] || [ "${got}" -lt "${want}" ] || grep -qE 'FAILURES!!!|Process crashed|INSTRUMENTATION_(FAILED|ABORTED)' <<< "${out}"; then
    echo "::error title=Instrumented tests failed::exit ${rc}, tests passed: ${got:-none}, expected at least ${want}"
    return 1
  fi
  echo "instrumented result: ${got} tests passed (${want} in the sources)"
}

a7_instrumented() {
  local rc=0 n f
  if [ -n "${A7_TEST_APK:-}" ]; then a7_instrumented_prebuilt; return; fi
  # no prebuilt APK (the fast loop and a local run, which have the generated project): Gradle builds and runs them
  echo "--- connectedDebugAndroidTest of :fhr-intake (STORY-001.copyIntake)"
  ( cd apps/mobile/android && a7_run "${A7_GRADLE_TIMEOUT:-900}" "gradle connectedDebugAndroidTest of :fhr-intake" bash "${GITHUB_WORKSPACE:-$(git rev-parse --show-toplevel)}/scripts/ci/retry.sh" --label gradle-androidtest -- ./gradlew :fhr-intake:connectedDebugAndroidTest --no-daemon --console=plain ) || rc=$?
  # the result files have spaces in their names ("TEST-emulator-5554 - 16_...xml"): read them NUL-separated and never from stdin (an unquoted loop once read the script's stdin and hung the step for 26 minutes)
  while IFS= read -r -d '' f; do
    n="$(grep -o '<testsuite [^>]*' "${f}" < /dev/null | head -n 1 | grep -oE '(tests|failures|errors|skipped)="[0-9]+"' | tr '\n' ' ')"
    echo "instrumented result: ${n}"
    grep -B1 '<failure' "${f}" < /dev/null 2> /dev/null | grep -o 'testcase name="[^"]*"' | head -n 20 | sed 's/^/  FAILED: /'
  done < <(find apps/mobile -path '*androidTest-results*' -name 'TEST-*.xml' -type f -print0 2> /dev/null)
  return "${rc}"
}

# What every group that uses the system picker needs, once per emulator: the adb and maestro shims, the database command, the seed, the fixtures in Downloads and Pictures, and one real pick from Downloads
# (the picker opens where the app last picked from). Sets ashim, mshim and A7_CANARY for the caller's script.
a7_prepare() {
  [ -z "${A7_PREPARED:-}" ] || return 0
  if [ ! -f e2e/mobile/STORY-001-upload.sh ] || [ ! -d apps/mobile/src/upload ]; then
    echo "::notice title=S5-A7 flows skipped::apps/mobile/src/upload or e2e/mobile/STORY-001-upload.sh is not in this tree; nothing to run."
    return 0
  fi
  export FLOW_TIMEOUT=240
  ashim="$(a7_adb_shim)"; mshim="$(a7_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)"
  rm -f "${MAESTRO_OUT}/a7-driver-failed.txt"
  echo "adb shim for run-as installed; su answers: $(adb shell 'su 0 id' 2> /dev/null | tr -d '\r' | cut -c1-40 || true)"
  a7_seed seed-upload-roles
  local counts
  a7_step "page counts of fx18"
  mapfile -t counts < <(timeout 30 bash -c "$(declare -f a7_page_counts); a7_page_counts" < /dev/null)
  export REMOVED="${counts[0]}" KEPT="${counts[1]}" SIZES; SIZES="$(a7_sizes_regex)"
  export PSQL="timeout 60 psql ${SUPABASE_DB_URL}" # the driver script runs `$PSQL -c ...` unquoted: every database call has a limit
  # the picker opens where the app last picked from: one real pick from Downloads first (our warm-up flow), so the protected flows start in Downloads
  # everything the picker will be asked for is pushed BEFORE the warm-up, so the media index has it when needed (run 50888034526: a file pushed a few minutes later was not listed)
  A7_CANARY="cnry-${RANDOM}${RANDOM}" # short: the picker shortens a long name in the middle, and the flow taps the whole name
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx22-digital-pdf-text-layer/report.pdf /sdcard/Download/fhr-warmup.pdf > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx22-digital-pdf-text-layer/report.pdf "/sdcard/Download/${A7_CANARY}.pdf" > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx21-scanned-pdf-no-text-layer/report.pdf /sdcard/Download/fhr-fixture-scan.pdf > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx18-cover-summary-blank-removed-digital/report.pdf /sdcard/Download/fhr-fixture-removal.pdf > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx22-digital-pdf-text-layer/report.pdf /sdcard/Download/fhr-fixture-report.pdf > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx20-phone-photo-jpeg/report.jpg /sdcard/Pictures/fhr-photo-1.jpg > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx20-phone-photo-jpeg/degraded/dim-photo.jpg /sdcard/Pictures/fhr-photo-2.jpg > /dev/null
  PATH="${ashim}:${PATH}" adb push fixtures/reports/fx20-phone-photo-jpeg/degraded/low-dpi.jpg /sdcard/Pictures/fhr-photo-3.jpg > /dev/null
  sleep 5
  run_flow "STORY-001-picker-warmup" -e "WHO=${WHO}" -e "WARMUP_FILE=fhr-warmup.pdf" || echo "::warning title=Picker warm-up failed::STORY-001-picker-warmup did not finish; the upload flows may not find their files"
  A7_PREPARED=1
}

s5a7_checks() {
  local failed="" pkg="${APP_ID}" left t0 i
  if [ ! -f e2e/mobile/STORY-001-upload.sh ] || [ ! -d apps/mobile/src/upload ]; then
    echo "::notice title=S5-A7 flows skipped::apps/mobile/src/upload or e2e/mobile/STORY-001-upload.sh is not in this tree; nothing to run."
    return 0
  fi
  a7_prepare
  export FLOW_TIMEOUT=240
  echo "--- STORY-001-upload.sh (the file, optimise, removal, three photos and viewer flows, with the device checks between them): REMOVED=${REMOVED} KEPT=${KEPT}"
  # the driver script: six flows of at most FLOW_TIMEOUT each, with device checks between them
  PATH="${ashim}:${mshim}:${PATH}" a7_run "${A7_UPLOAD_SCRIPT_TIMEOUT:-1200}" "STORY-001-upload.sh (all upload flows)" sh e2e/mobile/STORY-001-upload.sh || failed="${failed} upload-script"
  a7_log_optimise_branch
  if [ -r "${MAESTRO_OUT}/a7-driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/a7-driver-failed.txt"
  fi

  # R3: kill the app in the middle of a job. The flow picks a file and stops on the person screen (the app removes every copy before the review screen), so a copy sits in files/inbox. Then am force-stop, relaunch, and the inbox is empty at the moment
  # Home is first drawn (the app sweeps the inbox at start, before Home).
  a7_seed seed-upload-roles
  a7_step "kill mid-job: flow, then force-stop and relaunch"
  adb shell settings put global window_animation_scale 0 > /dev/null 2>&1 || true
  run_flow "STORY-001-upload-killed-midjob" -e "WHO=${WHO}" -e "PERSON_ID=${PERSON_ID}" || failed="${failed} killed-midjob-flow"
  left="$(PATH="${ashim}:${PATH}" adb shell run-as "${pkg}" ls files/inbox 2> /dev/null | tr -d '\r' | wc -l | tr -d ' ')"
  echo "files/inbox entries before the kill: ${left} (the job was under way: expected 1 or more)"
  [ "${left:-0}" -ge 1 ] || failed="${failed} killed-midjob-no-copy-before-kill"
  adb shell rm -f /sdcard/ui.xml > /dev/null 2>&1 || true
  adb shell am force-stop "${pkg}"
  adb shell monkey -p "${pkg}" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1 || true
  t0=$SECONDS; i=0
  until adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 && adb shell cat /sdcard/ui.xml 2> /dev/null | grep -q 'resource-id="home-title"'; do
    i=$((i + 1)); [ "${i}" -lt 40 ] || break; sleep 0.5
  done
  echo "Home drawn after $((SECONDS - t0)) s (polls: ${i}); checking the inbox now"
  PATH="${ashim}:${PATH}" a7_run 120 "device check inbox after the kill" sh e2e/mobile/STORY-001-upload-device-checks.sh inbox || failed="${failed} killed-midjob-inbox"

  export FLOW_TIMEOUT=240
  # M-A7-2: FLAG_SECURE on every upload screen (the existing `secure` step, called while the screen is up), and no copy in files/inbox or cache/ after a cancel (sheet excluded: no copy yet; person, pages,
  # review), a refusal (a synthetic file that is not a PDF, judged by its bytes) and a sign-out (cancel, then Sign out). An engine too_large or timeout refusal has no fixture here and is NOT covered.
  adb shell "printf 'synthetic bytes, not a report' > /sdcard/Download/fhr-refuse.pdf" > /dev/null 2>&1 || true
  a7_stage "stage-sheet-secure" sheet stay fhr-fixture-report.pdf secure
  a7_stage "stage-person-secure" person stay fhr-fixture-report.pdf secure
  a7_stage "stage-pages-secure" pages stay fhr-fixture-report.pdf secure
  a7_stage "stage-review-secure" review stay fhr-fixture-report.pdf secure
  a7_stage "stage-refused-secure" refused stay fhr-refuse.pdf secure
  a7_stage "cancel-on-person" person cancel fhr-fixture-report.pdf
  a7_stage "cancel-on-pages" pages cancel fhr-fixture-report.pdf
  a7_stage "cancel-on-review" review cancel fhr-fixture-report.pdf
  a7_stage "cancel-on-refused" refused cancel fhr-refuse.pdf
  a7_stage "signout-after-cancel" review signout fhr-fixture-report.pdf
  adb shell rm -f /sdcard/Download/fhr-refuse.pdf > /dev/null 2>&1 || true

  # R4: a picked file whose display name is a unique canary; the name must not appear in the app's log.
  a7_step "canary flow"
  a7_seed seed-upload-roles
  adb logcat -c
  adb logcat -c
  run_flow "STORY-001-upload-canary" -e "WHO=${WHO}" -e "PERSON_ID=${PERSON_ID}" -e "CANARY_FILE=${A7_CANARY}.pdf" || failed="${failed} canary-flow"
  echo "--- upload_* codes of the app after the canary flow"; a7_run 120 "print app codes" bash scripts/ci/print-app-codes.sh 'upload_[a-z0-9_]+'
  a7_step "canary check"
  a7_canary_check "${A7_CANARY}" || failed="${failed} canary-in-log"
  adb shell rm -f "/sdcard/Download/${A7_CANARY}.pdf" > /dev/null 2>&1 || true

  # R7.2: the app lock across the picker (the E2E build locks after 5 s in the background, apps/mobile/src/lock-timeout.ts; needs S5-B3).
  if [ -f apps/mobile/src/lock-timeout.ts ]; then
    a7_step "lock across the picker"
    a7_seed seed-upload-roles
    adb shell locksettings set-pin 1234
    run_flow "STORY-001-lock-across-picker" -e "WHO=${WHO}" || failed="${failed} lock-across-picker"
    adb shell locksettings clear --old 1234 > /dev/null 2>&1 || true
  else
    echo "::notice title=S5-A7 lock across the picker skipped::apps/mobile/src/lock-timeout.ts (the E2E lock time of S5-B3) is not in this tree."
  fi
  export FLOW_TIMEOUT=120
  bash scripts/ci/timing.sh mark "S5-A7 flows and device checks"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-A7 checks failed::${failed}"
    return 1
  fi
}

# The instrumented tests of the intake module: ci.yml's parts run the test APK of android-build; without it, Gradle and the generated Android project are needed.
s5a7_instrumented_checks() {
  if [ ! -f e2e/mobile/STORY-001-upload.sh ] || [ ! -d apps/mobile/src/upload ]; then
    echo "::notice title=S5-A7 flows skipped::apps/mobile/src/upload or e2e/mobile/STORY-001-upload.sh is not in this tree; nothing to run."
    return 0
  fi
  a7_step "instrumented tests of the intake module"
  a7_instrumented || { echo "::error title=S5-A7 checks failed::instrumented-intake-tests"; return 1; }
  bash scripts/ci/timing.sh mark "S5-A7 instrumented tests"
}
