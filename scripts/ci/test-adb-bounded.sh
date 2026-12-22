#!/usr/bin/env bash
# Self-test of scripts/ci/adb-bounded.sh with a fake adb. Run: bash scripts/ci/test-adb-bounded.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; d="$(mktemp -d)"; trap 'rm -rf "${d}"' EXIT
mkdir -p "${d}/real"
cat > "${d}/real/adb" << 'FAKE'
#!/bin/sh
# fake adb: "hang" sleeps, anything else prints its arguments
case " $* " in *" hang "*) sleep 30 ;; esac
echo "fake adb $*"
FAKE
chmod +x "${d}/real/adb"
export PATH="${d}/real:${PATH}" ADB_SHIM_DIR="${d}/shim" ADB_CALL_TIMEOUT=1 ADB_LONG_TIMEOUT=3 ADB_BREAKER_AFTER=2 RUNNER_TEMP="${d}"
. "${here}/adb-bounded.sh"
install_bounded_adb > /dev/null
fail=0
ok() { echo "ok   $1"; }; bad() { echo "FAIL $1"; fail=1; }
out="$(adb shell echo hi 2> /dev/null)"; [ "${out}" = "fake adb shell echo hi" ] && ok "a normal call passes through" || bad "pass-through (${out})"
out="$(adb -s emulator-5554 shell echo hi 2> /dev/null)"; [ "${out}" = "fake adb -s emulator-5554 shell echo hi" ] && ok "-s serial is skipped when finding the command" || bad "-s"
s=$SECONDS; adb shell hang > /dev/null 2> "${d}/err"; rc=$?
{ [ "${rc}" = 124 ] && [ $((SECONDS - s)) -lt 10 ] && grep -q 'adb call timed out' "${d}/err"; } && ok "a hanging call ends with 124 after the limit, with a warning" || bad "hang rc=${rc}"
if grep -q 'hang' "${d}/err"; then bad "the warning must not echo the arguments"; else ok "the warning does not echo the arguments"; fi
adb logcat hang > /dev/null 2>&1; rc=$?
[ "${rc}" = 124 ] && ok "second timeout" || bad "second timeout rc=${rc}"
s=$SECONDS; adb shell hang > /dev/null 2>&1; rc=$?
{ [ "${rc}" = 124 ] && [ $((SECONDS - s)) -lt 1 ]; } && ok "after the breaker trips, calls fail at once" || bad "breaker rc=${rc} in $((SECONDS - s)) s"
adb shell echo hi > /dev/null 2>&1; [ "$?" = 124 ] && ok "even a healthy command fails at once after the breaker" || bad "breaker on healthy command"
out="$(adb devices 2> /dev/null)"; [ "${out}" = "fake adb devices" ] && ok "devices still runs after the breaker" || bad "devices (${out})"
adb wait-for-device > /dev/null 2>&1; [ "$?" = 124 ] && ok "wait-for-device is also stopped by the breaker" || bad "wait-for-device"
[ "${fail}" = 0 ] && echo "adb-bounded.sh: all cases pass"
exit "${fail}"
