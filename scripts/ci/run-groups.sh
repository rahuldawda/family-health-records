#!/usr/bin/env bash
# The group loop of an Android part (run-maestro.sh, MODE english; self-test test-run-groups.sh; docs/CI.md, "Android in parallel parts").
# Every group runs, also after one failed, and the part then ends red with one ::error line that names every failed group.
# Each group runs in a subshell of its own, so that `set -e` stays effective inside it and an `exit` in it ends the group, not the loop.
# What the group set for later groups (exported variables, and the few globals named below) is written on the way out and read back here.
# Stops early only if the emulator no longer answers after a failed group, so a dead device does not use up the step's time limit.

# runs in the group's subshell, on every way out of it
run_groups_leave() { # $1: state file
  local pids v
  set +e
  pids="$(jobs -p)" # a mock server the group did not get to stop
  # shellcheck disable=SC2086
  [ -z "${pids}" ] || kill ${pids} 2> /dev/null
  {
    export -p | sed 's/^declare -x /declare -gx /'
    for v in START_RETRIES DRIVER_LOST_COUNT A7_PREPARED A7_CANARY ashim mshim; do
      [ -z "${!v+x}" ] || printf 'declare -g %s=%q\n' "${v}" "${!v}"
    done
  } > "$1"
}

run_groups_device_answers() {
  timeout 20 adb reconnect offline > /dev/null 2>&1 || true
  [ "$(timeout 30 adb get-state 2> /dev/null | tr -d '\r')" = "device" ] \
    && [ "$(timeout 30 adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = "1" ]
}

# what a failed group can leave behind; each call is bounded and none fails the loop
run_groups_reset_device() {
  if declare -F restore_state > /dev/null; then restore_state; fi # PIN, night mode, font scale, airplane mode
  timeout 30 adb shell wm size reset > /dev/null 2>&1 || true
  timeout 30 adb shell wm density reset > /dev/null 2>&1 || true
}

run_groups() { # $@: group names; each is a function group_<name>
  local g rc state failed="" left="" flow_timeout="${FLOW_TIMEOUT-}" flow_timeout_set="${FLOW_TIMEOUT+x}"
  state="$(mktemp)"
  while [ "$#" -gt 0 ]; do
    g="$1"; shift
    echo "--- group ${g} (part ${ANDROID_PART:-all})"
    : > "${state}"
    # not in an `if` or `||` list: bash would switch `set -e` off inside the group
    set +e
    (
      trap 'run_groups_leave "${state}"' EXIT
      set -euo pipefail
      "group_${g}"
    )
    rc=$?
    set -e
    # shellcheck disable=SC1090
    . "${state}"
    bash "$(dirname "${BASH_SOURCE[0]}")/timing.sh" mark "group ${g}"
    [ "${rc}" -ne 0 ] || continue
    failed="${failed} ${g}"
    echo "group ${g} FAILED (exit ${rc})"
    if [ -n "${flow_timeout_set}" ]; then export FLOW_TIMEOUT="${flow_timeout}"; else unset FLOW_TIMEOUT; fi
    if ! run_groups_device_answers; then
      left="$*"
      echo "::error title=Emulator gone::the device no longer answers after group ${g}; stopping. Groups not run: ${left:-none}"
      break
    fi
    run_groups_reset_device
  done
  rm -f "${state}"
  if [ -n "${failed}" ]; then
    echo "::error title=Android groups failed::failed:${failed}${left:+ (not run, emulator gone: ${left})}"
    return 1
  fi
}
