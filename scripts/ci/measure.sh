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
  [ "${LOOK}" = calm ] && calm="-calm"
  echo "=== ${CASE}: ${WIDTH}x${HEIGHT}, font ${4}, ${LOOK}"
  adb shell wm density 160; adb shell wm size "${WIDTH}x${HEIGHT}"; adb shell settings put system font_scale "$4"; sleep 3
  measure_values "${calm}"
  [ "${SHORT}" = 1 ] || measure_trends "${calm}"
  measure_card "${LOOK}"
}
group_measure() {
  local FLOW_TIMEOUT=240
  measure_case standard-320 320 640 1.0 standard
  measure_case standard-390 390 844 1.0 standard
  measure_case calm-390 390 844 1.0 calm
  measure_case standard-320-200 320 640 2.0 standard 1
  measure_case calm-390-200 390 844 2.0 calm 1
  adb shell wm size reset; adb shell wm density reset; adb shell settings put system font_scale 1.0
  echo "MEASURE-LOST|${MEASURE_LOST:- none}"
}
