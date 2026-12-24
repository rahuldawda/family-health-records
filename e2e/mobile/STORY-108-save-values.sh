#!/bin/sh
# STORY-108 AC1 AC4 AC15 (S5-A12, Android; qa-lead): the driver of STORY-108-save-values.yaml on an emulator. UNRUN until an emulator job runs it. Run from the repo root.
# Env: PSQL (a psql command line to the local database), PKG (default dev.fhr.app); the stand-in and Supabase variables of e2e/support/seed-duplicates.ts, whose family is used.
# What only a device can say: the phone's PDFium text gives the values of the fixture, and none of the report's text is in logcat.
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-values.pdf >/dev/null
sh e2e/mobile/STORY-001-upload-device-checks.sh perms
export FILE=fhr-fixture-values.pdf
adb logcat -G 16M >/dev/null 2>&1 || true
log=$(mktemp)
procs=$(mktemp)
checks=0
mark=''
sampler=''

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

# after each look: nothing of the report is in logcat, but for what Maestro's own process printed (scripts/ci/logcat-proof.sh, logcat_marked)
check_log() { # $1: the start mark of this look
  checks=$((checks + 1))
  end="s108-end-$checks-$$"
  adb shell log -t FhrCheck "$end"
  adb logcat -d -v threadtime >"$log" || fail "logcat could not be read"
  adb shell ps -A -o PID,UID,NAME 2>/dev/null | tr -d '\r' >>"$procs" || true
  rc=0
  bash -c '. scripts/ci/logcat-proof.sh && logcat_marked "$@"' logcat "$log" "$1" "$end" "$procs" 'Total Cholesterol' CHOL_TOTAL NON_HDL_C 'Test Patient A' 'Example Diagnostics Lab' || rc=$?
  [ "$rc" != 1 ] || fail "text of the report is in logcat"
  [ "$rc" = 0 ] || fail "the logcat check could not run"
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

# the stored switch ships off: leave it off for whatever runs next on this database, pass or fail
trap 'stop_sampling; rm -f "$log" "$procs"; $PSQL -q -c "update app.settings set auto_accept_enabled = false"' EXIT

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
  [ -z "$mark" ] || check_log "$mark" # what was written after the last look's check, before it is cleared away
  mark="s108-start-$look-$$"
  : >"$procs" # the samples of this look only
  adb logcat -c || true
  adb shell log -t FhrCheck "$mark"
  start_sampling
  maestro test e2e/mobile/STORY-108-save-values.yaml -e WHO="$WHO" -e PERSON_ID="$OWNER_PROFILE" -e FILE="$FILE" -e AUTO="$SURE" -e LOOK="$look"
  stop_sampling
  check_rows "$OWNER_PROFILE"
  check_log "$mark"
  echo "ok: nothing of the report in logcat ($look)"
  echo "ok: STORY-108 $look"
done
adb shell settings put system font_scale 1.0
