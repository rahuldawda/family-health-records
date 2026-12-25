#!/bin/sh
# STORY-108 AC1 AC4 AC15 (S5-A12, Android; qa-lead): the driver of STORY-108-save-values.yaml on an emulator. UNRUN until an emulator job runs it. Run from the repo root.
# Env: PSQL (a psql command line to the local database), PKG (default dev.fhr.app); the stand-in and Supabase variables of e2e/support/seed-duplicates.ts, whose family is used.
# What only a device can say: the phone's PDFium text gives the values of the fixture, and none of the report's text is in logcat.
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-values.pdf >/dev/null
sh e2e/mobile/STORY-001-upload-device-checks.sh perms
export FILE=fhr-fixture-values.pdf
export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded
resized=$(adb logcat -G 16M 2>&1) && echo "logcat -G 16M: accepted $resized" || echo "logcat -G 16M: refused $resized"
adb logcat -g 2>&1 || true
log=$(mktemp)
procs=$(mktemp)
checks=0
mark=''
sampler=''
stream=''

# who is who while the flow runs: Maestro removes its driver when it closes, so a list taken afterwards cannot name the pid that wrote the log
start_sampling() {
  : >"$log.sampling"
  (while [ -e "$log.sampling" ] && kill -0 $$ 2>/dev/null; do
    adb shell ps -A -o PID,UID,NAME </dev/null 2>/dev/null | tr -d '\r' >>"$procs" || true
    sleep 2
  done) &
  sampler=$!
}
stop_sampling() {
  rm -f "$log.sampling"
  [ -z "$sampler" ] || wait "$sampler" 2>/dev/null || true
  sampler=''
}

# after each look: nothing of the report is in the log recorded since the driver started, but for what Maestro's own process printed (scripts/ci/logcat-proof.sh, logcat_marked)
check_log() { # $1: the start mark of this look
  checks=$((checks + 1))
  stop_sampling
  end="s108-end-$checks-$$"
  adb shell log -t FhrCheck "$end"
  bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "$end" || fail "the recorded log has no end mark"
  bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_check "$@"' logcat "$log" "$stream" || fail "the log was not recorded whole"
  cp "$log" "$log.seen" # the stream keeps writing while the copy is read
  adb shell ps -A -o PID,UID,NAME 2>/dev/null | tr -d '\r' >>"$procs" || true
  rc=0
  bash -c '. scripts/ci/logcat-proof.sh && logcat_marked "$@"' logcat "$log.seen" "$1" "$end" "$procs" 'Total Cholesterol' CHOL_TOTAL NON_HDL_C 'Test Patient A' 'Example Diagnostics Lab' || rc=$?
  [ "$rc" != 1 ] || fail "text of the report is in logcat"
  [ "$rc" = 0 ] || fail "the logcat check could not run"
  start_sampling
}

# the device's auto-accept switch as shipped: off, every value waits
SURE=$(node -e "process.stdout.write(require('./packages/core/src/extraction/thresholds.json').autoAcceptOn === false ? 'pending' : 'auto_accepted')")

check_rows() { # $1: the person
  got=$($PSQL -At -F, -c "select v.marker_code, v.value_original, v.verification_status, v.page_no, v.taken_on from public.lab_values v join public.documents d on d.id = v.document_id where d.profile_id = '$1' and d.status = 'ready' order by v.marker_code collate \"C\"")
  want='CHOL_TOTAL,212,auto_accepted,1,2026-03-14
HDL_C,42,auto_accepted,1,2026-03-14
LDL_C,136,auto_accepted,1,2026-03-14
NON_HDL_C,170,pending,1,2026-03-14
TG,168,auto_accepted,1,2026-03-14
VLDL_C,33.6,auto_accepted,1,2026-03-14'
  [ "$SURE" = auto_accepted ] || want=$(printf '%s\n' "$want" | sed 's/,auto_accepted,/,pending,/')
  [ "$got" = "$want" ] || fail "the stored rows are not the values of the fixture (synthetic): $got"
}

# the looks below set the server's switch both ways: leave it as it was found (the migrations turn it on, STORY-117) for whatever runs next on this database, pass or fail
found=$($PSQL -At -c "select auto_accept_enabled from app.settings")
case "$found" in t | f) ;; *) fail "the stored switch could not be read" ;; esac
trap 'stop_sampling; bash -c '\''. scripts/ci/logcat-proof.sh && logcat_stream_stop "$@"'\'' logcat "$stream"; rm -f "$log" "$log.err" "$log.seen" "$procs"; $PSQL -q -c "update app.settings set auto_accept_enabled = '\''$found'\''"' EXIT
trap 'exit 1' HUP INT TERM

# one recording for all three looks, so no line between two looks is lost
adb logcat -c || true
stream=$(bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_start "$@"' logcat "$log")
mark="s108-start-$$"
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "$mark" || fail "the recorded log has no start mark"
start_sampling

DEVICE=$SURE
for look in standard calm server-off; do
  SURE=$DEVICE
  if [ "$look" = calm ]; then
    eval "$(node e2e/support/seed-duplicates.ts seed-duplicates calm | sed 's/^/export /')"
    adb shell settings put system font_scale 2.0
  else
    eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
    adb shell settings put system font_scale 1.0
  fi
  if [ "$look" = server-off ]; then
    SURE=pending
    $PSQL -q -c "update app.settings set auto_accept_enabled = false"
  else
    $PSQL -q -c "update app.settings set auto_accept_enabled = true"
  fi
  maestro test e2e/mobile/STORY-108-save-values.yaml -e WHO="$WHO" -e PERSON_ID="$OWNER_PROFILE" -e FILE="$FILE" -e AUTO="$SURE" -e LOOK="$look"
  check_rows "$OWNER_PROFILE"
  check_log "$mark"
  echo "ok: nothing of the report in logcat ($look)"
  echo "ok: STORY-108 $look"
done
adb shell settings put system font_scale 1.0
