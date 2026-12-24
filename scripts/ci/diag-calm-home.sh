#!/usr/bin/env bash
# DIAGNOSIS ONLY (branch ci/diag-calm-home, never merged). Sourced by run-maestro.sh. Synthetic data, so whole dumps go to the log.
diag_capture() { # $1: label
  echo "::group::DIAG $1 screencap"; adb exec-out screencap -p | base64 -w 200; echo "DIAG-END-PNG"; echo "::endgroup::"
  echo "::group::DIAG $1 uiautomator"; adb shell uiautomator dump /sdcard/a.xml; adb shell cat /sdcard/a.xml | sed 's/></>\n</g'; echo; echo "::endgroup::"
  echo "::group::DIAG $1 uiautomator --windows"; adb shell uiautomator dump --windows /sdcard/w.xml; adb shell cat /sdcard/w.xml | sed 's/></>\n</g'; echo; echo "::endgroup::"
  echo "::group::DIAG $1 maestro hierarchy"
  local out; out="$(mktemp)"
  timeout 90 maestro hierarchy > "${out}" 2>&1 &
  local pid=$! i
  # the accessibility window list exists only while a driver that asks for windows is connected
  for i in $(seq 1 30); do
    sleep 2
    if adb shell dumpsys accessibility | grep -q 'AccessibilityWindowInfo\['; then break; fi
    kill -0 "${pid}" 2> /dev/null || break
  done
  local a11y; a11y="$(adb shell dumpsys accessibility)"
  wait "${pid}" || echo "maestro hierarchy exit $?"
  cat "${out}"; rm -f "${out}"; echo "::endgroup::"
  echo "::group::DIAG $1 dumpsys accessibility (while maestro was connected, try ${i})"; echo "${a11y}"; echo "::endgroup::"
  echo "::group::DIAG $1 dumpsys window windows"; adb shell dumpsys window windows; echo "::endgroup::"
  echo "::group::DIAG $1 dumpsys input (windows and touchable regions)"; adb shell dumpsys input | grep -E "name=|touchableRegion|frame="; echo "::endgroup::"
}

diag_pass() { # $1: label
  seed_b seed-summary-calm
  local args=(-e "OUT_CODE=${OUT_CODE}" -e "OUT_VALUE=${OUT_VALUE}" -e "LATEST_CODE=${LATEST_CODE}" -e "LATEST_VALUE=${LATEST_VALUE}" -e "BIG_CODE=${BIG_CODE}" -e "BIG_VALUE=${BIG_VALUE}"
    -e "MANY_NAME=${MANY_NAME}" -e "MANY_OUT_TOTAL=${MANY_OUT_TOTAL}" -e "MANY_LATEST_TOTAL=${MANY_LATEST_TOTAL}" -e "MANY_OUT_HIDDEN_CODE=${MANY_OUT_HIDDEN_CODE}" -e "MANY_LATEST_HIDDEN_CODE=${MANY_LATEST_HIDDEN_CODE}" -e "WHO=owner")
  run_flow "STORY-028-health-summary-calm" "${args[@]}" || echo "DIAG $1: calm flow failed"
  diag_capture "$1-bottom"
  run_flow "STORY-028-calm-home-for-hierarchy" || echo "DIAG $1: hierarchy flow failed"
  diag_capture "$1-after-tap"
  seed_b seed-summary-calm
  run_flow "DIAG-half" || echo "DIAG $1: half flow failed"
  diag_capture "$1-half"
  run_flow "STORY-028-calm-home-for-hierarchy" || echo "DIAG $1: hierarchy flow failed (half)"
}

group_diag_calm() {
  local -x FLOW_TIMEOUT=240
  diag_pass marker
  # STORY-102 AC17 once, at normal text size, with the placed marker
  local s102_failed=""
  seed_b seed-emergency-alone
  s102_step night-no s102_night no
  s102_step form run_flow "STORY-102-live-form"
  s102_step night-yes s102_night yes
  s102_step follows-dark s102_reads cool-system-dark
  s102_step form-kept-device run_flow "STORY-102-live-field"
  s102_step light s102_choose light cool-light-light
  s102_step form-kept-mode run_flow "STORY-102-live-form-again"
  s102_step night-no s102_night no
  echo "DIAG STORY-102 failed steps: ${s102_failed:-none}"
  adb uninstall "${APP_ID}" > /dev/null 2>&1 || true
  adb install -r "${NOMARKER_APK}"
  select_app_links
  diag_pass nomarker
}
