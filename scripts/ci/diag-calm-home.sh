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

diag_views() { # $1: label. Every view with its local, unclipped frame (left,top-right,bottom), and the clipped screen bounds
  echo "::group::DIAG $1 dumpsys activity top"; adb shell dumpsys activity top | sed -n '/View Hierarchy:/,/Looper/p'; echo "::endgroup::"
  echo "::group::DIAG $1 uiautomator"; adb shell uiautomator dump /sdcard/a.xml > /dev/null; adb shell cat /sdcard/a.xml | sed 's/></>\n</g'; echo; echo "::endgroup::"
}

diag_pass() { # $1: label
  seed_b seed-summary-calm
  local args=(-e "OUT_CODE=${OUT_CODE}" -e "OUT_VALUE=${OUT_VALUE}" -e "LATEST_CODE=${LATEST_CODE}" -e "LATEST_VALUE=${LATEST_VALUE}" -e "BIG_CODE=${BIG_CODE}" -e "BIG_VALUE=${BIG_VALUE}"
    -e "MANY_NAME=${MANY_NAME}" -e "MANY_OUT_TOTAL=${MANY_OUT_TOTAL}" -e "MANY_LATEST_TOTAL=${MANY_LATEST_TOTAL}" -e "MANY_OUT_HIDDEN_CODE=${MANY_OUT_HIDDEN_CODE}" -e "MANY_LATEST_HIDDEN_CODE=${MANY_LATEST_HIDDEN_CODE}" -e "WHO=owner")
  if run_flow "STORY-028-health-summary-calm" "${args[@]}"; then
    echo "DIAG RESULT $1: calm flow passed"
  else
    echo "DIAG RESULT $1: calm flow FAILED"
    diag_views "$1-failed"
    for _ in 1 2 3 4 5 6; do adb shell input swipe 160 500 160 180 600; sleep 1; done
    diag_views "$1-failed-after-adb-swipes"
  fi
  seed_b seed-summary-calm
  run_flow "DIAG-half" || echo "DIAG $1: half flow failed"
  diag_views "$1-fresh-half"
  for _ in 1 2 3 4 5 6 7 8; do adb shell input swipe 160 500 160 180 600; sleep 1; done
  diag_views "$1-fresh-end"
}

group_diag_calm() {
  # proof of the fix: the amended flow and the hierarchy flow, three times, with the limits the runner now has
  local -x FLOW_TIMEOUT=240
  local n started args
  for n in 1 2 3; do
    seed_b seed-summary-calm
    args=(-e "OUT_CODE=${OUT_CODE}" -e "OUT_VALUE=${OUT_VALUE}" -e "LATEST_CODE=${LATEST_CODE}" -e "LATEST_VALUE=${LATEST_VALUE}" -e "BIG_CODE=${BIG_CODE}" -e "BIG_VALUE=${BIG_VALUE}"
      -e "MANY_NAME=${MANY_NAME}" -e "MANY_OUT_TOTAL=${MANY_OUT_TOTAL}" -e "MANY_LATEST_TOTAL=${MANY_LATEST_TOTAL}" -e "MANY_OUT_HIDDEN_CODE=${MANY_OUT_HIDDEN_CODE}" -e "MANY_LATEST_HIDDEN_CODE=${MANY_LATEST_HIDDEN_CODE}" -e "WHO=owner")
    started=$SECONDS
    if run_flow "STORY-028-health-summary-calm" "${args[@]}" && run_flow "STORY-028-calm-home-for-hierarchy"; then echo "DIAG RESULT ${n}: passed in $((SECONDS - started)) s"; else echo "DIAG RESULT ${n}: FAILED"; exit 1; fi
  done
}
