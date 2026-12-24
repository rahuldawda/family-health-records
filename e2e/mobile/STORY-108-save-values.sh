#!/bin/sh
# STORY-108 AC1 AC4 AC15 (S5-A12, Android; qa-lead): the driver of STORY-108-save-values.yaml on an emulator. UNRUN until an emulator job runs it. Run from the repo root.
# Env: PSQL (a psql command line to the local database), PKG (default dev.fhr.app); the stand-in and Supabase variables of e2e/support/seed-duplicates.ts, whose family is used.
# What only a device can say: the phone's PDFium text gives the values of the fixture, and none of the report's text is in logcat.
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-values.pdf >/dev/null
sh e2e/mobile/STORY-001-upload-device-checks.sh perms
export FILE=fhr-fixture-values.pdf
adb logcat -c || true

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
trap '$PSQL -q -c "update app.settings set auto_accept_enabled = false"' EXIT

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
  echo "ok: STORY-108 $look"
done
adb shell settings put system font_scale 1.0

# One capture, then the same five markers as before, each a failure. A hit says what was found and who wrote it (the fixture is synthetic, so the line may be printed; 10 lines a marker).
log=$(mktemp)
adb logcat -d -v threadtime > "$log" || true
who() { # $1: pid. The process name and uid: from the system's "Start proc <pid>:<name>/<uid>" line, else from ps (a process that still lives)
  w=$(grep -o "Start proc $1:[^ ]*" "$log" | head -n 1 | cut -d: -f2 || true)
  [ -n "$w" ] || w=$(adb shell ps -A -o PID,UID,NAME 2>/dev/null | tr -d '\r' | awk -v p="$1" '$1 == p { print $3 "/" $2 }' || true)
  echo "${w:-unknown (the process has ended and no Start proc line is in the buffer)}"
}
report_marker() { # $1: marker
  echo "--- marker found: $1 ($(grep -c -e "$1" "$log") lines; the first 10 follow)"
  grep -e "$1" "$log" | grep -v -e 'eyJ' -e 'Bearer' | head -n 10 | while read -r day time pid tid level rest; do
    echo "time=$day $time pid=$pid process=$(who "$pid" </dev/null) level=$level"
    printf '  %s\n' "$rest" | cut -c1-600
  done
}

lines=$(wc -l < "$log" | tr -d ' ')
if [ "$lines" -gt 0 ]; then
  found=''
  for marker in 'Total Cholesterol' CHOL_TOTAL NON_HDL_C 'Test Patient A' 'Example Diagnostics Lab'; do
    if grep -q -e "$marker" "$log"; then report_marker "$marker"; found="$found [$marker]"; fi
  done
  if [ -n "$found" ]; then
    echo "--- uids of the app and of the test driver"
    adb shell pm list packages -U 2>/dev/null | tr -d '\r' | grep -e 'dev\.fhr\.app' -e 'dev\.mobile\.maestro' || true
    rm -f "$log"
    fail "text of the report is in logcat:$found"
  fi
  rm -f "$log"
  echo "ok: nothing of the report in logcat"
else
  rm -f "$log"
  echo "NOTE: logcat could not be read on this runner; the grep for the report's text did not run (say so in the PR)"
fi
