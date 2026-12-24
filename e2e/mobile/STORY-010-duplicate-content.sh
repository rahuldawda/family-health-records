#!/bin/sh
# STORY-010 AC-4 (Android; qa-lead): the driver of the same-content flow. UNRUN until an emulator job runs it. Run from the repo root. Env: PSQL and the variables of e2e/support/seed-duplicates.ts.
# Synthetic fixtures only: fx01 is saved first (through the app), the second file is a re-issued copy of it with one added line
# (fixtures/generator/reissue.mjs; fx36 differs only in metadata, which the upload removes).
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
counts() { eval "$(node e2e/support/seed-duplicates.ts duplicates-counts "$PARENT")"; echo "$DOCS $UPLOADING $ACTIVITY"; }
adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-content-a.pdf >/dev/null
adb push fixtures/duplicates/fx01-reissued/report.pdf /sdcard/Download/fhr-fixture-content-b.pdf >/dev/null
. /dev/stdin <<WORDS
$(node e2e/support/seed-duplicates.ts duplicates-env)
WORDS
CONTENT_RE='A report from Example Diagnostics Lab on 14 Mar 2026 with the same values is already saved\.'
eval "$(node e2e/support/seed-duplicates.ts seed-duplicates | sed 's/^/export /')"
maestro test e2e/mobile/STORY-009-first-save.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE=fhr-fixture-content-a.pdf
[ "$($PSQL -At -c "select count(*) from public.lab_values where profile_id = '$PARENT'")" -gt 0 ] || fail "the first report has no stored values"
second() { maestro test e2e/mobile/STORY-010-duplicate-content.yaml -e WHO="$WHO" -e PARENT="$PARENT" -e FILE=fhr-fixture-content-b.pdf -e CONTENT_RE="$CONTENT_RE" -e SKIP="$SKIP" -e SAVE_ANYWAY="$SAVE_ANYWAY" -e CHOICE="$1" -e AFTER="$2"; }
before=$(counts)
second upload-repeat-skip upload-skipped
[ "$(counts)" = "$before" ] || fail "Skip changed the documents, the unfinished documents or the activity entries"
second upload-repeat-save upload-saved
[ "$($PSQL -At -c "select count(*) from public.documents where profile_id = '$PARENT' and status = 'ready'")" = "2" ] || fail "Save anyway did not make a second document"
[ "$($PSQL -At -c "select count(distinct sha256) from public.documents where profile_id = '$PARENT' and status = 'ready'")" = "2" ] || fail "the two stored files are the same file"
echo "ok: STORY-010 same-content flow"
