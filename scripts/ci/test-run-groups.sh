#!/usr/bin/env bash
# Self-test of run-groups.sh with fake groups and a fake adb. No device, no network.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; d="$(mktemp -d)"; trap 'rm -rf "${d}"' EXIT; fail=0
cat > "${d}/adb" << 'ADB'
#!/bin/sh
echo "$*" >> "${FAKE_DIR}/adb.log"
case "$*" in
  get-state) [ -f "${FAKE_DIR}/gone" ] && exit 1; echo device ;;
  "shell getprop sys.boot_completed") echo 1 ;;
esac
exit 0
ADB
chmod +x "${d}/adb"
cat > "${d}/run.sh" << 'RUN'
set -euo pipefail
. "${HERE}/run-groups.sh"
restore_state() { echo restore >> "${FAKE_DIR}/adb.log"; }
group_a() { echo ran-a; START_RETRIES=" from-a"; export CARRIED=yes; A7_PREPARED=1; }
group_b() { echo ran-b; }
group_c() { echo "ran-c retries=${START_RETRIES} carried=${CARRIED:-no} prepared=${A7_PREPARED:-no} timeout=${FLOW_TIMEOUT:-unset}"; }
group_exits() { echo ran-exits; exit 1; }
# the line after the failing command must not run: set -e is effective inside a group
group_seterr() { echo ran-seterr; helper; echo SET-E-LOST; }
helper() { false; echo SET-E-LOST; }
group_unset() { echo ran-unset; echo "${NEVER_SET}"; }
group_leaves() { echo ran-leaves; local -x FLOW_TIMEOUT=999; sleep 60 > /dev/null 2>&1 & echo "$!" > "${FAKE_DIR}/bg.pid"; false; }
group_kills_device() { echo ran-kill; touch "${FAKE_DIR}/gone"; return 1; }
START_RETRIES=""
run_groups "$@"
echo LOOP-PASSED
RUN
run() { rm -f "${d}/gone" "${d}/adb.log" "${d}/bg.pid"; out="$(env -u FLOW_TIMEOUT HERE="${here}" FAKE_DIR="${d}" RUNNER_TEMP="${d}" GITHUB_STEP_SUMMARY= PATH="${d}:${PATH}" bash "${d}/run.sh" "$@" 2>&1)"; rc=$?; }
has() { grep -qF -- "$1" <<< "${out}" || { echo "FAIL ${name}: missing '$1'"; printf '%s\n' "${out}"; fail=1; }; }
hasnt() { ! grep -qF -- "$1" <<< "${out}" || { echo "FAIL ${name}: has '$1'"; fail=1; }; }
red() {
  [ "${rc}" -eq 1 ] || { echo "FAIL ${name}: exit ${rc}, expected 1"; fail=1; }
  hasnt LOOP-PASSED; hasnt SET-E-LOST
  [ "$(grep -c '::error title=Android groups failed::' <<< "${out}")" = 1 ] || { echo "FAIL ${name}: not exactly one summary line"; fail=1; }
}

name=all-pass; run a b c
[ "${rc}" -eq 0 ] || { echo "FAIL ${name}: exit ${rc}"; printf '%s\n' "${out}"; fail=1; }
has LOOP-PASSED; has "retries= from-a carried=yes prepared=1"; hasnt "::error"
name=fail-first; run exits b c; red; has ran-b; has ran-c; has "::error title=Android groups failed::failed: exits"
name=fail-middle; run a seterr c; red; has ran-c; has "carried=yes prepared=1"; has "failed: seterr"
name=fail-last; run a b unset; red; has "failed: unset"
name=two-fail; run exits b seterr; red; has "failed: exits seterr"
name=leftovers; run leaves c; red; has "timeout=unset"
for want in restore "shell wm size reset" "shell wm density reset"; do grep -qxF "${want}" "${d}/adb.log" || { echo "FAIL ${name}: no '${want}'"; fail=1; }; done
sleep 1
case "$(ps -o stat= -p "$(cat "${d}/bg.pid")" 2> /dev/null)" in "" | Z*) ;; *) echo "FAIL ${name}: background job still runs (stat $(ps -o stat=,args= -p "$(cat "${d}/bg.pid")"))"; kill "$(cat "${d}/bg.pid")"; fail=1 ;; esac
name=emulator-gone; run a kills_device b c; red; hasnt ran-b; hasnt ran-c; has "::error title=Emulator gone::"; has "failed: kills_device (not run, emulator gone: b c)"
[ "${fail}" -eq 0 ] && echo "test-run-groups: all cases passed"
exit "${fail}"
