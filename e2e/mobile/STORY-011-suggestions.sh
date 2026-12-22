#!/usr/bin/env bash
# STORY-008 AC-1 to AC-3 and STORY-011 AC-5 to AC-7 (Android, S5-A8): the driver of the suggestion flows on an emulator. UNRUN until an emulator job runs it. Run from the repo root, after the E2E build is installed and
# the local stack is up. Same shape as STORY-001-upload.sh (S5-A7): it seeds, pushes the fixtures, runs each flow with the words and values the flows need, and reads the database between and after flows (a flow cannot).
# Needs: PSQL (a psql command line to the local database, e.g. `psql $SUPABASE_DB_URL`), SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (the seed's environment), adb, maestro, node 26.
# Words come from the English catalogue and values from the fixtures' expected.json through `node e2e/support/seed-s5a.ts suggest-env`: nothing is typed into a flow. The picker (DocumentsUI) lists a PDF by name; a photo is picked by position.
set -euo pipefail
: "${PSQL:?PSQL is not set}"

fail() { echo "FAIL: $*" >&2; exit 1; }
eval "$(node e2e/support/seed-s5a.ts suggest-env)"
ENVNAMES="WHO PATIENT_A PATIENT_B RAVI OWNER_PROFILE FILE SUGGESTED HELP LAB_WORD BILL_WORD OTHER_WORD CHOOSE_WORD QUESTION TYPE_REASON DATE_REASON NAME_ANSWER NOT_A_DATE DATE_NOT_FOUND CALM_DATE_RE LINE_A LINE_RAVI KEPT BANNER_RE KEEP_BUTTON DATE_TEXT DATE_ISO EXP_LAB EXP_DOCTOR EXP_TYPE EDITED_LAB EDITED_DOCTOR EDITED_DATE EDITED_DATE_ISO"

seed() { # $1: the seed command; exports the NAME=value lines it prints
  local k v
  while IFS='=' read -r k v; do case "$k" in WHO | PATIENT_A | PATIENT_B | RAVI | OWNER_PROFILE) export "$k=$v" ;; esac; done < <(node e2e/support/seed-s5a.ts "$1")
}
flow() { # $1: the flow's name; $2: the file in Downloads the flow picks
  local name="$1"; export FILE="${2:-}"
  local args=() n
  for n in $ENVNAMES; do [ -n "${!n:-}" ] && args+=(-e "$n=${!n}"); done
  echo "--- maestro test e2e/mobile/$name.yaml"
  maestro test "e2e/mobile/$name.yaml" "${args[@]}"
}
count() { $PSQL -At -c "select count(*) from public.documents where status = 'ready'"; }
row() { $PSQL -At -F '|' -c "select doc_type, coalesce(doc_date::text, ''), coalesce(lab_or_hospital, ''), coalesce(doctor, ''), profile_id from public.documents where status = 'ready' order by created_at desc limit 1"; }
expect_row() { # $1: what the newest ready document must hold, as type|date|lab|doctor|profile
  local got; got="$(row)"
  [ "$got" = "$1" ] || fail "the saved document is not what the flow left (got a row of ${#got} characters; wanted ${#1}): compare in the log of the flow, no values are printed"
  echo "ok: the saved row is as expected"
}

# the flow's list of types is the core's list, in its order (STORY-008 AC-1: the rows of the sheet are asserted in the order the flow lists them)
node --input-type=module -e '
  import { readFileSync } from "node:fs";
  import { DOCUMENT_TYPES } from "./packages/core/src/extraction/doc-type.ts";
  const flow = readFileSync("e2e/mobile/STORY-008-document-type.yaml", "utf8");
  const listed = [...new Set([...flow.matchAll(/upload-type-option-([a-z_]+)/g)].map((m) => m[1]))];
  const order = [...flow.matchAll(/upload-type-option-([a-z_]+)/g)].map((m) => m[1]);
  const keys = DOCUMENT_TYPES.map((t) => t.key);
  const inFlow = keys.filter((k) => listed.includes(k));
  if (JSON.stringify(inFlow) !== JSON.stringify(keys)) { console.error("the flow does not list the nine types of the core"); process.exit(1); }
  const first = keys.map((k) => order.indexOf(k));
  if (first.some((v, i) => i > 0 && v < first[i - 1])) { console.error("the flow lists the types in another order than the core"); process.exit(1); }
  console.log("ok: the flow lists the nine types in the core order");
'

adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-a8-fx01.pdf > /dev/null
adb push fixtures/reports/fx21-scanned-pdf-no-text-layer/report.pdf /sdcard/Download/fhr-a8-fx21.pdf > /dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/fhr-a8-fx01.pdf > /dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/fhr-a8-fx21.pdf > /dev/null 2>&1 || true
sleep 3 # the media index needs a moment before the picker lists a pushed file (a fixed wait for the platform, not for the app)

# STORY-008 AC-3: fx01 is a lab report; the person changes it to Bill; the saved doc_type is bill
seed seed-suggest-people; flow STORY-008-document-type fhr-a8-fx01.pdf
expect_row "bill|$DATE_ISO|$EXP_LAB_RAW|$EXP_DOCTOR_RAW|$PATIENT_A"

# STORY-011 AC-5: cancel leaves no row; then Save stores the edited values and nothing else
seed seed-suggest-people; flow STORY-011-metadata-cancel fhr-a8-fx01.pdf
[ "$(count)" = "0" ] || fail "a document row exists after Cancel: the suggestions were saved without Save"
echo "ok: nothing was saved before Save"
seed seed-suggest-people; flow STORY-011-metadata-confirm fhr-a8-fx01.pdf
expect_row "$EXP_TYPE|$EDITED_DATE_ISO|$EDITED_LAB|$EDITED_DOCTOR|$PATIENT_A"

# STORY-011 AC-6: a wrong date blocks Save, an empty one does not (the saved row is undated)
seed seed-suggest-people; flow STORY-011-date-error fhr-a8-fx01.pdf
expect_row "$EXP_TYPE||$EXP_LAB_RAW|$EXP_DOCTOR_RAW|$PATIENT_A"

# STORY-011 AC-7: the name on the report is a question; the document is Ravi's after "keep", Test Patient A's after "Change person"
seed seed-suggest-people; flow STORY-011-name-banner fhr-a8-fx01.pdf
expect_row "$EXP_TYPE|$DATE_ISO|$EXP_LAB_RAW|$EXP_DOCTOR_RAW|$RAVI"
seed seed-suggest-people; flow STORY-011-name-change fhr-a8-fx01.pdf
expect_row "$EXP_TYPE|$DATE_ISO|$EXP_LAB_RAW|$EXP_DOCTOR_RAW|$PATIENT_A"

# nothing found (a scan with no text): Other, no suggestions, Save on, an empty row
seed seed-suggest-people; flow STORY-011-empty fhr-a8-fx21.pdf
expect_row "other||||$PATIENT_A"

# offline at the review step
seed seed-suggest-people; flow STORY-011-offline fhr-a8-fx01.pdf
[ "$(count)" = "0" ] || fail "a document row exists after an offline review that was never saved"

# font scale 1.3 and 2.0: the fields can be reached and typed into with the banner open
for scale in 1.3 2.0; do
  adb shell settings put system font_scale "$scale"
  seed seed-suggest-people; flow STORY-011-font-scale fhr-a8-fx01.pdf
done
adb shell settings put system font_scale 1.0

# Calm: the owner's look is Calm
seed seed-suggest-people-calm; flow STORY-011-calm fhr-a8-fx01.pdf
expect_row "$EXP_TYPE|$DATE_ISO|||$RAVI" # Calm never shows the lab and doctor, so they are not saved (TL decision D5)
seed seed-suggest-people-calm; flow STORY-011-calm-empty fhr-a8-fx21.pdf
expect_row "bill||||$PATIENT_A"

# a photo (fx27, handwritten): picked by position, so exactly one photo is left in the picker's folder
adb shell rm -f /sdcard/Download/fhr-photo-1.jpg /sdcard/Download/fhr-photo-2.jpg /sdcard/Download/fhr-photo-3.jpg /sdcard/Pictures/fhr-photo-1.jpg /sdcard/Pictures/fhr-photo-2.jpg /sdcard/Pictures/fhr-photo-3.jpg > /dev/null 2>&1 || true
adb push fixtures/reports/fx27-prescription-handwritten-jpeg/report.jpg /sdcard/Download/fhr-a8-photo.jpg > /dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/fhr-a8-photo.jpg > /dev/null 2>&1 || true
adb shell content call --uri content://media/external_primary/file --method scan_volume --arg external_primary > /dev/null 2>&1 || true
sleep 3
seed seed-suggest-people; flow STORY-011-photo-empty ""
echo "ok: STORY-008 and STORY-011 Android flows"
