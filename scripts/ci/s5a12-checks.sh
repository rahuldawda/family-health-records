#!/usr/bin/env bash
# S5-A12 (STORY-108): the Android save-values flow in the `android` job. Sourced by run-maestro.sh (defines a function only; it uses a7_adb_shim and a7_maestro_shim of s5a7-checks.sh, and
# dump_diagnostics, APP_ID and MAESTRO_OUT from run-maestro.sh). The driver is e2e/mobile/STORY-108-save-values.sh; only the environment around it is here.
s5a12_checks() {
  local failed="" ashim mshim dname
  if [ ! -f e2e/mobile/STORY-108-save-values.sh ] || [ ! -f apps/mobile/src/upload/ValueLines.tsx ]; then
    echo "::notice title=S5-A12 flow skipped::the driver or the value lines are not in this tree; nothing to run."
    return 0
  fi
  export FLOW_TIMEOUT=240
  ashim="$(a7_adb_shim)"; mshim="$(a7_maestro_shim)"
  export MAESTRO_OUT APP_ID FHR_REPO_ROOT="$(pwd)" PKG="${APP_ID}"
  export PSQL="psql ${SUPABASE_DB_URL}"
  rm -f "${MAESTRO_OUT}/a7-driver-failed.txt"
  echo "--- STORY-108-save-values.sh (Standard, then Calm at font scale 2.0)"
  PATH="${ashim}:${mshim}:${PATH}" sh e2e/mobile/STORY-108-save-values.sh || failed="save-values-script"
  if [ -r "${MAESTRO_OUT}/a7-driver-failed.txt" ]; then
    while read -r dname; do [ -z "${dname}" ] || dump_diagnostics "${dname}"; done < "${MAESTRO_OUT}/a7-driver-failed.txt"
  fi
  adb shell settings put system font_scale 1.0 > /dev/null 2>&1 || true
  adb shell rm -f /sdcard/Download/fhr-fixture-values.pdf > /dev/null 2>&1 || true
  export FLOW_TIMEOUT=120
  bash scripts/ci/timing.sh mark "S5-A12 flow and device checks"
  if [ -n "${failed}" ]; then
    echo "::error title=S5-A12 checks failed::${failed}"
    return 1
  fi
}
