#!/usr/bin/env bash
# S5-A8 (STORY-008 AC-1 to AC-3, STORY-011 AC-5 to AC-7): the Android suggestion flows in the `android` job. Sourced by run-maestro.sh after s5a7-checks.sh (defines a function only; it uses the helpers of
# s5a7-checks.sh: a7_run, a7_step, a7_adb_shim, a7_maestro_shim, and run-maestro.sh's dump_diagnostics, APP_ID and MAESTRO_OUT). The protected driver e2e/mobile/STORY-011-suggestions.sh seeds, pushes the
# fixtures, runs STORY-008-document-type and the STORY-011-* flows (cancel, confirm, date error, name banner and change, empty, offline, font scale 1.3 and 2.0, Calm, a photo) and reads the database after
# each. It is run as it is: only the harness around it is here. Every call is bounded and named before it runs (docs/CI.md, "A failed flow must fail fast").

# What differs in the newest saved row, without printing a value: lengths, null-ness and how many times the flows' own synthetic test strings (Edited Lab Name, Dr Edited Name) occur in the fields.
# For "the saved document is not what the flow left" (the driver prints only lengths).
a8_row_shape() {
  echo "--- S5-A8 shape of the newest ready row: type length | date is null | lab length | lab: edited-string count | doctor length | doctor: edited-string count | newline in lab or doctor"
  a7_run 60 "row shape" bash -c "${PSQL} -At -F ' | ' -c \"select length(doc_type), doc_date is null, length(coalesce(lab_or_hospital,'')), (length(coalesce(lab_or_hospital,''))-length(replace(coalesce(lab_or_hospital,''),'Edited Lab Name','')))/15, length(coalesce(doctor,'')), (length(coalesce(doctor,''))-length(replace(coalesce(doctor,''),'Dr Edited Name','')))/14, strpos(coalesce(lab_or_hospital,'')||coalesce(doctor,''), chr(10)) > 0 from public.documents where status = 'ready' order by created_at desc limit 1\"" || true
}

# Who finished the activity? On a failed driver run (the flow that failed is the last one run, so its logcat is still there): the activity manager's lines about the app and the resumed activity, bounded.
# No app data: the filter keeps system lines and lines that name the package.
a8_lifecycle_dump() {
  echo "--- S5-A8 lifecycle evidence after the failure (ActivityTaskManager, am_*, wm_* and dev.fhr.app lines of the last 400 in main and events)"
  a7_run 60 "lifecycle logcat" bash -c "adb logcat -d -b main,events -t 400 2>/dev/null | grep -E 'ActivityTaskManager|am_|wm_|dev.fhr.app' | cut -c1-240 | tail -n 200" || true
  a7_run 30 "resumed activities" bash -c "adb shell dumpsys activity activities 2>/dev/null | grep -E 'topResumed|mResumed'" || true
}

s5a8_checks() {
  local failed="" ashim mshim
  if [ ! -f e2e/mobile/STORY-011-suggestions.sh ] || [ ! -f apps/mobile/src/upload/ReviewParts.tsx ]; then
    echo "::notice title=S5-A8 flows skipped::e2e/mobile/STORY-011-suggestions.sh or apps/mobile/src/upload/ReviewParts.tsx is not in this tree; nothing to run."
    return 0
  fi
  export FLOW_TIMEOUT=240
  ashim="$(a7_adb_shim)"; mshim="$(a7_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)"
  rm -f "${MAESTRO_OUT}/a7-driver-failed.txt"
  export PSQL="timeout 60 psql ${SUPABASE_DB_URL}" # the driver runs `$PSQL -c ...` unquoted: every database call has a limit
  echo "--- STORY-011-suggestions.sh (STORY-008 document type, STORY-011 suggestions: cancel, confirm, date error, name banner and change, empty, offline, font scale 1.3 and 2.0, Calm, photo)"
  PATH="${ashim}:${mshim}:${PATH}" a7_run "${A8_SCRIPT_TIMEOUT:-2400}" "STORY-011-suggestions.sh (all suggestion flows)" bash e2e/mobile/STORY-011-suggestions.sh || failed="${failed} suggestions-script"
  if [ -n "${failed}" ]; then a8_lifecycle_dump; a8_row_shape; fi
  if [ -r "${MAESTRO_OUT}/a7-driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/a7-driver-failed.txt"
  fi
  # after the dumps, so that they show the screen at the text size the flow failed at: the app stays open and lays it out again at the new size (plugins/with-font-scale.ts, STORY-001)
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  export FLOW_TIMEOUT=120
  bash scripts/ci/timing.sh mark "S5-A8 suggestion flows"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-A8 checks failed::${failed}"
    return 1
  fi
}
