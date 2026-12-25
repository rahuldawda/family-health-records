#!/bin/sh
# STORY-009 AC-3 and SEC-A9-13 (S5-A9, Android): the driver of the duplicate-warning flows on an emulator. UNRUN until an emulator job runs it. Run from the repo root.
# Env: PSQL (a psql command line to the local database), PKG (default dev.fhr.app); the stand-in and Supabase variables of e2e/support/seed-duplicates.ts.
# What only a device can say is checked here: FLAG_SECURE while the warning is up, no hash in logcat (when logcat can be read; otherwise the run says so and the PR must say so), and the rows after Skip and Save anyway.
# A hash is never printed: the greps use it and the messages name the place only.
set -e
PKG="${PKG:-dev.fhr.app}"
fail() { echo "FAIL: $*" >&2; exit 1; }
counts() { eval "$(node e2e/support/seed-duplicates.ts duplicates-counts "$PARENT")"; echo "$DOCS $UPLOADING $ACTIVITY"; }
adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-dup.pdf >/dev/null
sh e2e/mobile/STORY-001-upload-device-checks.sh perms
. /dev/stdin <<WORDS
$(node e2e/support/seed-duplicates.ts duplicates-env)
WORDS
export FILE=fhr-fixture-dup.pdf
export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded
adb logcat -c || true
log=$(mktemp)
std_hashes=$(mktemp); calm_hashes=$(mktemp)
stream=$(bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_start "$@"' logcat "$log")
trap 'bash -c '\''. scripts/ci/logcat-proof.sh && logcat_stream_stop "$@"'\'' logcat "$stream"; rm -f "$log" "$log.err" "$std_hashes" "$calm_hashes"' EXIT
trap 'exit 1' HUP INT TERM
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "s009-start-$$" || fail "the recorded log has no start mark"

# ---- standard look
eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
maestro test e2e/mobile/STORY-009-first-save.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE"
[ "$($PSQL -At -c "select count(*) from public.documents where profile_id = '$PARENT' and status = 'ready'")" = "1" ] || fail "the first copy was not saved once"
eval "$(node e2e/support/seed-duplicates.ts duplicates-sentence "$PARENT")"
maestro test e2e/mobile/STORY-009-warning-shown.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE" -e SAME_RE="$SAME_RE" -e SKIP="$SKIP" -e SAVE_ANYWAY="$SAVE_ANYWAY" -e REASON="$REASON"
sh e2e/mobile/STORY-001-upload-device-checks.sh secure   # SEC-A9-13: the window is secure with the warning on screen

before=$(counts)
maestro test e2e/mobile/STORY-009-duplicate-file.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE" -e SAME_RE="$SAME_RE" -e SKIP="$SKIP" -e SKIPPED="$SKIPPED"
[ "$(counts)" = "$before" ] || fail "Skip changed the documents, the unfinished documents or the activity entries"
sh e2e/mobile/STORY-001-upload-device-checks.sh inbox

for scale in 1.3 2.0; do
  adb shell settings put system font_scale "$scale"
  maestro test e2e/mobile/STORY-009-font-scale.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE" -e SAME_RE="$SAME_RE" -e SKIPPED="$SKIPPED"
done
adb shell settings put system font_scale 1.0
[ "$(counts)" = "$before" ] || fail "a Skip at a large font scale changed the data"

maestro test e2e/mobile/STORY-009-save-anyway.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE" -e SAME_RE="$SAME_RE" -e SAVE_ANYWAY="$SAVE_ANYWAY"
[ "$($PSQL -At -c "select count(*) from public.documents where profile_id = '$PARENT' and status = 'ready'")" = "2" ] || fail "Save anyway did not make a second document"
[ "$($PSQL -At -c "select count(distinct sha256) from public.documents where profile_id = '$PARENT'")" = "1" ] || fail "the two documents do not carry the same sha256"

# ---- the Trash
eval "$(node e2e/support/seed-duplicates.ts duplicates-trash "$PARENT")"
maestro test e2e/mobile/STORY-009-trash.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE" -e TRASH_RE="$TRASH_RE" -e SKIP="$SKIP" -e SAVE_ANYWAY="$SAVE_ANYWAY" -e REASON="$REASON"

# the hashes of the standard family's documents (the stored copy's and the original's), read before the Calm seed wipes them; the log is checked at the end
hashes() { $PSQL -At -c "select sha256 from public.documents where profile_id = '$PARENT' union select source_sha256 from public.documents where profile_id = '$PARENT'" > "$1" || fail "the fixture's hashes could not be read"; }
hashes "$std_hashes"

# ---- Calm look
eval "$(node e2e/support/seed-duplicates.ts seed-duplicates calm | sed 's/^/export /')"
maestro test e2e/mobile/STORY-009-first-save.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE"
eval "$(node e2e/support/seed-duplicates.ts duplicates-sentence "$PARENT")"
maestro test e2e/mobile/STORY-009-calm.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE="$FILE" -e SAME_RE="$SAME_RE" -e SKIP="$SKIP" -e SAVE_ANYWAY="$SAVE_ANYWAY" -e REASON="$REASON" -e SKIPPED="$SKIPPED"

# ---- logcat: no hash of the fixture anywhere in the log of ALL the flows above, standard and Calm
hashes "$calm_hashes"
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "s009-end-$$" || fail "the recorded log has no end mark"
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_check "$@"' logcat "$log" "$stream" || fail "the log was not recorded whole"
bash -c '. scripts/ci/logcat-proof.sh && logcat_hashes "$@"' logcat "$log" "$std_hashes" "$calm_hashes" || fail "the hash check of logcat did not pass"
echo "ok: no hash of the fixture in logcat"
echo "ok: STORY-009 duplicate flows"
