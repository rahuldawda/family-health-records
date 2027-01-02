# THROWAWAY (branch test/new-look-flows-measure, never merged). Sourced by run-maestro.sh, group `measure`: goes through the screens of the new look and prints where everything stands (measure-print.mjs).
# Each screen is read twice: in the window as a person has it, and on a window 1900 high (Android allows about 3 times the real height), where most pages are laid out whole. Density 160, so a pixel is a dp.
MEASURE_LOST=""

measure_dump() { # $1 case, $2 screen, $3 window or page
  local f="${RUNNER_TEMP:-/tmp}/measure.json"
  if timeout 90 maestro hierarchy > "${f}" 2> /dev/null && node scripts/ci/measure-print.mjs "${f}" "$1" "$2" "$3"; then return 0; fi
  echo "::warning title=Measure::no dump of $2 in $1 ($3)"; MEASURE_LOST="${MEASURE_LOST} $1/$2/$3"
}
measure_step() { # $1 step, the rest: -e pairs. Not run_flow: a step that fails must not end the run
  local step="$1"; shift
  timeout 240 maestro test -e "STEP=${step}" "$@" e2e/mobile/MEASURE-steps.yaml > "${RUNNER_TEMP:-/tmp}/measure-step.txt" 2>&1 && return 0
  echo "::warning title=Measure::the step ${step} failed in ${CASE}"; grep -E "FAILED|Element not found|Assertion" "${RUNNER_TEMP:-/tmp}/measure-step.txt" | head -5
  return 1
}
measure_screen() { # $1 screen name, $2 step or "-", the rest: -e pairs
  local screen="$1" step="$2"; shift 2
  if [ "${step}" != "-" ] && ! measure_step "${step}" "$@"; then MEASURE_LOST="${MEASURE_LOST} ${CASE}/${screen}"; return 1; fi
  sleep 2
  measure_dump "${CASE}" "${screen}" window
  adb shell wm size "${WIDTH}x1900" > /dev/null; sleep 3
  measure_dump "${CASE}" "${screen}" page
  adb shell wm size "${WIDTH}x${HEIGHT}" > /dev/null; sleep 2
}
measure_values() { # the made-up review world: Home, reports, a report, the check page, sheets, family, settings, a notice
  seed_review "seed-review$1"
  # the name of the design audit (made up): it broke into two lines at 390
  psql "${SUPABASE_DB_URL}" -q -c "update public.profiles set full_name = 'Lakshmi Rao' where full_name = 'Olive Owner'" || true
  local a=(-e "WHO=owner" -e "DOC_ID=${DOC_A_ID}" -e "HDL_ID=${HDL_ID}" -e "LDL_ID=${LDL_ID}")
  if [ "${SHORT}" = 1 ]; then
    measure_step signin "${a[@]}" && measure_screen home home "${a[@]}"
    measure_step reports "${a[@]}" && measure_screen report report "${a[@]}" && measure_screen check check "${a[@]}"
    return 0
  fi
  measure_screen sign-in signin "${a[@]}" && measure_screen home home "${a[@]}"
  measure_screen person-sheet person "${a[@]}" && measure_step back "${a[@]}"
  measure_screen reports reports "${a[@]}" && measure_screen report report "${a[@]}"
  if [ -z "$1" ]; then measure_screen value-dialog value-sheet "${a[@]}" && measure_step back "${a[@]}"; fi
  measure_screen check check "${a[@]}" && { measure_screen fix-this-value fix "${a[@]}" && measure_step back "${a[@]}"; measure_screen leave-dialog dialog "${a[@]}" && measure_step leave-check "${a[@]}"; }
  measure_step to-home "${a[@]}"
  measure_screen add-report add "${a[@]}" && measure_step back "${a[@]}"
  if [ -z "$1" ]; then measure_screen family family "${a[@]}" && measure_step to-home "${a[@]}"; fi
  adb shell cmd connectivity airplane-mode enable
  measure_screen notice notice "${a[@]}"
  adb shell cmd connectivity airplane-mode disable; sleep 6
  measure_screen settings settings "${a[@]}"
}
measure_trends() {
  seed_b "seed-trends$1"
  local a=(-e "WHO=owner" -e "CODE=CHOL_TOTAL")
  measure_step signin "${a[@]}" && measure_screen home-full home "${a[@]}"
  measure_screen trends trends "${a[@]}" && measure_screen one-test test "${a[@]}"
}
measure_card() {
  seed_b "seed-emergency-$1"
  local a=(-e "WHO=brother" -e "PERSON_ID=${PERSON_ID}")
  measure_step signin "${a[@]}" && measure_step home "${a[@]}" && measure_screen emergency-card card "${a[@]}"
  [ "${SHORT}" = 1 ] || measure_screen card-edit card-edit "${a[@]}"
}
measure_case() { # $1 name, $2 width, $3 height, $4 font scale, $5 standard or calm, $6 1 = Home, report, check page and card only
  local CASE="$1" WIDTH="$2" HEIGHT="$3" LOOK="$5" SHORT="${6:-0}" calm=""
  set +e # a screen that cannot be reached is noted, and the run goes on
  [ "${LOOK}" = calm ] && calm="-calm"
  echo "=== ${CASE}: ${WIDTH}x${HEIGHT}, font ${4}, ${LOOK}"
  adb shell wm density 160; adb shell wm size "${WIDTH}x${HEIGHT}"; adb shell settings put system font_scale "$4"; sleep 3
  measure_values "${calm}"
  [ "${SHORT}" = 1 ] || measure_trends "${calm}"
  measure_card "${LOOK}"
}
measure_size() { # sets the phone of a case: $1 name, $2 width, $3 height, $4 font scale, $5 standard or calm
  CASE="$1" WIDTH="$2" HEIGHT="$3" LOOK="$5" SHORT=0
  echo "=== ${CASE}: ${WIDTH}x${HEIGHT}, font ${4}, ${LOOK}"
  adb shell wm density 160; adb shell wm size "${WIDTH}x${HEIGHT}"; adb shell settings put system font_scale "$4"; sleep 3
}
measure_more_case() { # what the first list left out: the list of cards, Reports with several years, Home that starts without a connection, "Check before saving" and "Saved"
  local CASE WIDTH HEIGHT LOOK SHORT calm=""
  set +e # a screen that cannot be reached is noted, and the run goes on
  measure_size "$@"
  [ "${LOOK}" = calm ] && calm="calm"
  seed_b "seed-emergency-${LOOK}"
  local a=(-e "WHO=brother")
  measure_step signin "${a[@]}" && measure_step home "${a[@]}" && measure_screen card-list card-list "${a[@]}"
  if [ -z "${calm}" ]; then
    seed_b seed-reports
    a=(-e "WHO=owner" -e "DOC_ID=${REPORT_NEW:-}")
    measure_step signin "${a[@]}" && measure_step home "${a[@]}" && measure_screen reports-years reports "${a[@]}"
  fi
  seed_b "seed-trends${calm:+-calm}"
  a=(-e "WHO=owner")
  if measure_step signin "${a[@]}" && measure_step home "${a[@]}"; then
    adb shell cmd connectivity airplane-mode enable
    measure_screen home-offline restart "${a[@]}"
    adb shell cmd connectivity airplane-mode disable; sleep 8
  fi
  stop_app
  eval "$(node e2e/support/seed-duplicates.ts seed-duplicates ${calm} | sed 's/^/export /')"
  a=(-e "WHO=${WHO}" -e "PERSON_ID=${OWNER_PROFILE}" -e "FILE=fhr-fixture-values.pdf")
  measure_step signin "${a[@]}" && measure_step home "${a[@]}" && measure_screen upload-review review "${a[@]}" && measure_screen upload-saved saved "${a[@]}"
}
measure_end() {
  adb shell wm size reset; adb shell wm density reset; adb shell settings put system font_scale 1.0
  echo "MEASURE-LOST|${MEASURE_LOST:- none}"
  set -e
}
# Each group is a run of its own, side by side. `measure` is the run from before the design fixes (53260377891).
group_measure() {
  local FLOW_TIMEOUT=240
  measure_case standard-320 320 640 1.0 standard
  measure_case standard-390 390 844 1.0 standard
  measure_case calm-390 390 844 1.0 calm
  measure_case standard-320-200 320 640 2.0 standard 1
  measure_case calm-390-200 390 844 2.0 calm 1
  measure_end
}
group_measure_standard() { measure_case standard-320 320 640 1.0 standard; measure_case standard-390 390 844 1.0 standard; measure_end; }
group_measure_calm() { measure_case calm-390 390 844 1.0 calm; measure_case standard-320-200 320 640 2.0 standard 1; measure_case calm-390-200 390 844 2.0 calm 1; measure_end; }
group_measure_widths() { measure_case standard-360 360 740 1.0 standard; measure_case standard-412 412 915 1.0 standard 1; measure_case calm-320 320 640 1.0 calm 1; measure_end; }
group_measure_more() {
  a7_prepare
  adb push fixtures/reports/fx01-lipid-single-column-digital/report.pdf /sdcard/Download/fhr-fixture-values.pdf > /dev/null
  measure_more_case standard-320 320 640 1.0 standard
  measure_more_case standard-390 390 844 1.0 standard
  measure_more_case calm-390 390 844 1.0 calm
  measure_end
}
group_measure_calm320() { measure_case calm-320 320 640 1.0 calm 1; measure_end; }
# Home that starts without a connection, alone: for the fix of the offline start
group_measure_offline() {
  local CASE WIDTH HEIGHT LOOK SHORT c a
  set +e
  for c in "standard-320 320 640 1.0 standard" "standard-390 390 844 1.0 standard" "calm-390 390 844 1.0 calm" "standard-320-200 320 640 2.0 standard" "calm-390-200 390 844 2.0 calm"; do
    measure_size ${c}
    if [ "${LOOK}" = calm ]; then seed_b seed-trends-calm; else seed_b seed-trends; fi
    a=(-e "WHO=owner")
    if measure_step signin "${a[@]}" && measure_step home "${a[@]}"; then
      adb shell cmd connectivity airplane-mode enable
      measure_screen home-offline restart "${a[@]}"
      adb shell cmd connectivity airplane-mode disable; sleep 8
    fi
  done
  measure_end
}
# the emergency card alone (point B30: the gap between "Blood group" and the large letter)
group_measure_cards() {
  local CASE WIDTH HEIGHT LOOK SHORT c
  set +e
  for c in "standard-320 320 640 1.0 standard" "standard-390 390 844 1.0 standard" "calm-390 390 844 1.0 calm"; do measure_size ${c}; SHORT=1; measure_card "${LOOK}"; done
  measure_end
}
