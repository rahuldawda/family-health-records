#!/usr/bin/env bash
# S5-A9 (STORY-009, SEC-A9-13): the Android duplicate-warning flows in the `android` job. Sourced by run-maestro.sh (defines a function only; it uses a7_adb_shim and a7_maestro_shim of s5a7-checks.sh, and
# dump_diagnostics, APP_ID and MAESTRO_OUT from run-maestro.sh). The driver e2e/mobile/STORY-009-duplicate-file.sh (protected) seeds through e2e/support/seed-duplicates.ts, runs STORY-009-first-save and the other
# flows itself, and checks the rows and FLAG_SECURE. Only the environment around it is here.
s5a9_checks() {
  local failed="" ashim mshim dname
  if [ ! -f e2e/mobile/STORY-009-duplicate-file.sh ] || [ ! -f e2e/support/seed-duplicates.ts ] || [ ! -f apps/mobile/src/upload/RepeatWarning.tsx ]; then
    echo "::notice title=S5-A9 flows skipped::the driver, its seed or the warning is not in this tree; nothing to run."
    return 0
  fi
  export FLOW_TIMEOUT=240
  ashim="$(a7_adb_shim)"; mshim="$(a7_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)" PKG="${APP_ID}"
  export PSQL="psql ${SUPABASE_DB_URL}"
  rm -f "${MAESTRO_OUT}/a7-driver-failed.txt"
  echo "--- STORY-009-duplicate-file.sh (first save, the warning, Skip, large text, Save anyway)"
  PATH="${ashim}:${mshim}:${PATH}" sh e2e/mobile/STORY-009-duplicate-file.sh || failed="${failed} duplicate-file-script"
  if [ -f e2e/mobile/STORY-010-duplicate-content.sh ]; then
    echo "--- STORY-010-duplicate-content.sh (another file of a saved report)"
    PATH="${ashim}:${mshim}:${PATH}" sh e2e/mobile/STORY-010-duplicate-content.sh || failed="${failed} duplicate-content-script"
    adb shell rm -f /sdcard/Download/fhr-fixture-content-a.pdf /sdcard/Download/fhr-fixture-content-b.pdf > /dev/null 2>&1 || true
  fi
  if [ -r "${MAESTRO_OUT}/a7-driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/a7-driver-failed.txt"
  fi
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  adb shell rm -f /sdcard/Download/fhr-fixture-dup.pdf > /dev/null 2>&1 || true
  export FLOW_TIMEOUT=120
  bash scripts/ci/timing.sh mark "S5-A9 flows and device checks"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-A9 checks failed::${failed}"
    return 1
  fi
}
