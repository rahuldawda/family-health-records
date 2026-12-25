#!/bin/sh
# STORY-117 AC3 AC4 (Android): the driver of STORY-117-auto-accept.yaml on an emulator. Run from the repo root.
# Env: PSQL (a psql command line to the local database), PKG (default dev.fhr.app); the stand-in and Supabase variables of e2e/support/seed-duplicates.ts, whose family is used.
# The server's switch for values without a check is NOT set here: it is what the migrations left (STORY-117 turned it on). Without the switch-on the flow fails at the saved screen.
# Also: none of the report's text, the value typed in the correction or the words of its reason is in logcat.
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
PKG=${PKG:-dev.fhr.app}
adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-values.pdf >/dev/null
sh e2e/mobile/STORY-001-upload-device-checks.sh perms
export FILE=fhr-fixture-values.pdf
export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded
resized=$(adb logcat -G 16M 2>&1) && echo "logcat -G 16M: accepted $resized" || echo "logcat -G 16M: refused $resized"
log=$(mktemp)
procs=$(mktemp)
checks=0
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

# after each look: nothing of the report, or of the correction, is in the log recorded since the driver started, but for what Maestro's own process printed (scripts/ci/logcat-proof.sh, logcat_marked)
check_log() { # $1: the start mark
  checks=$((checks + 1))
  stop_sampling
  end="s117-end-$checks-$$"
  adb shell log -t FhrCheck "$end"
  bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "$end" || fail "the recorded log has no end mark"
  bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_check "$@"' logcat "$log" "$stream" || fail "the log was not recorded whole"
  cp "$log" "$log.seen" # the stream keeps writing while the copy is read
  adb shell ps -A -o PID,UID,NAME 2>/dev/null | tr -d '\r' >>"$procs" || true
  rc=0
  bash -c '. scripts/ci/logcat-proof.sh && logcat_marked "$@"' logcat "$log.seen" "$1" "$end" "$procs" 'Total Cholesterol' 'Total cholesterol' 'Non-HDL' CHOL_TOTAL NON_HDL_C 'Test Patient A' 'Example Diagnostics Lab' '207.35' 'Made up test words' || rc=$?
  [ "$rc" != 1 ] || fail "text of the report or of the correction is in logcat"
  [ "$rc" = 0 ] || fail "the logcat check could not run"
  start_sampling
}

check_rows() { # $1: the person. The corrected value is confirmed, the other sure ones stay accepted, the doubtful one still waits; one change, with its reason.
  got=$($PSQL -At -F, -c "select v.marker_code, v.value_original, v.verification_status from public.lab_values v join public.documents d on d.id = v.document_id where d.profile_id = '$1' and d.status = 'ready' order by v.marker_code collate \"C\"")
  want='CHOL_TOTAL,207.35,confirmed
HDL_C,42,auto_accepted
LDL_C,136,auto_accepted
NON_HDL_C,170,pending
TG,168,auto_accepted
VLDL_C,33.6,auto_accepted'
  [ "$got" = "$want" ] || fail "the stored rows are not the expected ones (synthetic): $got"
  got=$($PSQL -At -c "select concat_ws('|', h.action, h.reason_code, h.reason, h.before->>'value_original', h.after->>'value_original') from public.change_history h join public.lab_values v on v.id = h.lab_value_id where v.profile_id = '$1'")
  [ "$got" = 'correct_reading|other|Made up test words|212|207.35' ] || fail "the history is not the one correction with its reason (synthetic): $got"
}

trap 'stop_sampling; bash -c '\''. scripts/ci/logcat-proof.sh && logcat_stream_stop "$@"'\'' logcat "$stream"; rm -f "$log" "$log.err" "$log.seen" "$procs"' EXIT
trap 'exit 1' HUP INT TERM

# one recording for both looks, so no line between them is lost
adb logcat -c || true
stream=$(bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_start "$@"' logcat "$log")
mark="s117-start-$$"
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "$mark" || fail "the recorded log has no start mark"
start_sampling

for look in standard calm; do
  adb shell am force-stop "$PKG" </dev/null || true # a seed empties the family tables: the app of the flow before must not be reading them
  if [ "$look" = calm ]; then
    eval "$(node e2e/support/seed-duplicates.ts seed-duplicates calm | sed 's/^/export /')"
    adb shell settings put system font_scale 2.0
  else
    eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
    adb shell settings put system font_scale 1.0
  fi
  if ! maestro test e2e/mobile/STORY-117-auto-accept.yaml -e WHO="$WHO" -e PERSON_ID="$OWNER_PROFILE" -e FILE="$FILE" -e LOOK="$look"; then
    echo "stored switch for values without a check: $($PSQL -At -c 'select auto_accept_enabled from app.settings' || echo unread)"
    fail "STORY-117 flow ($look)"
  fi
  check_rows "$OWNER_PROFILE"
  check_log "$mark"
  echo "ok: nothing of the report or the correction in logcat ($look)"
  echo "ok: STORY-117 $look"
done
adb shell settings put system font_scale 1.0
