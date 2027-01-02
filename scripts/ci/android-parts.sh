#!/usr/bin/env bash
# Which Android flows run in which parallel part of the `android` check (docs/CI.md, "Android in parallel parts"). A GROUP is a function `group_<name>` in scripts/ci/run-maestro.sh;
# a PART is one emulator job that runs its groups in the order written here. scripts/ci/android-parts.test.mjs fails when a group is in no part (or in two), when a flow or driver in
# e2e/mobile is reached by no group, or when the matrix in ci.yml is not this list of parts. A new flow goes into a group; a new group goes onto one line below.
# The three boot_* groups and a7_instrumented are not flows of the English boot alone: ci.yml turns on the pseudo boot and the engine self-test for the part that lists them (`flags`).
ANDROID_PARTS="core records source source-font200 upload suggestions duplicates device corrections corrections-rest appearance check-notices"

android_part_groups() { # $1: part name, or all
  case "$1" in
    # values_to_check (STORY-013, STORY-014): seeds its own family and passes the seeded values to each flow
    core) echo "sign_in about_you error_boundary whose_reports values_to_check account_rights nightly_lock5 design" ;;
    records) echo "emergency trends" ;;
    # STORY-015 / 084 take about 36 min at both font sizes: one part per size
    source) echo "source_links" ;;
    source-font200) echo "source_links_font200 reports update_check" ;;
    # text_size (STORY-001: the text size changes while a report is being added) uses the picker too, and this part has room
    upload) echo "a7_upload text_size" ;;
    suggestions) echo "a8_suggestions" ;;
    duplicates) echo "a9_duplicates a12_save_values nightly_slice3" ;;
    device) echo "calm_first_run disclaimer family_exits guide_pictures a7_instrumented boot_pseudo boot_engines" ;;
    # STORY-114: one part cannot hold all of it under 30 min
    corrections) echo "corrections" ;;
    corrections-rest) echo "corrections_rest" ;;
    # STORY-102 (29 flow runs on a pull request) and STORY-107: with them `records` would pass 30 min
    appearance) echo "appearance value_rows" ;;
    # STORY-014 (design section 154): 16 flow runs on a 320x640 screen. STORY-117 (2 runs) is here because this part was the shortest with room (16 min) and no group in it sets the server switch
    # check_report (STORY-134, 4 flow runs): the page that checks a whole report
    check-notices) echo "check_notices a117_auto_accept check_report" ;;
    all) local p; for p in ${ANDROID_PARTS}; do android_part_groups "${p}"; done | tr '\n' ' '; echo ;;
    *) echo "::error::unknown Android part '$1' (known: ${ANDROID_PARTS})" >&2; return 2 ;;
  esac
}

# `bash scripts/ci/android-parts.sh flags <part>`: what the job of this part has to do besides the English boot, as GitHub step outputs.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  [ "${1:-}" = "flags" ] || { echo "usage: android-parts.sh flags <part>" >&2; exit 2; }
  groups=" $(android_part_groups "${2:?part required}") "
  for pair in "pseudo boot_pseudo" "engines boot_engines"; do
    read -r flag group <<< "${pair}"
    case "${groups}" in *" ${group} "*) echo "${flag}=true" ;; *) echo "${flag}=false" ;; esac
  done
fi
