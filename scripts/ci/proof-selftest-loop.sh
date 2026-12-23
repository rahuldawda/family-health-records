#!/usr/bin/env bash
# PROOF BRANCH ONLY, never merged. Two boots per option set: the first writes a marker, the second says whether it is still there.
set -uo pipefail
E="${ANDROID_HOME}/emulator/emulator"
S=emulator-5554
g() { timeout 20 adb -s "${S}" shell "$@" 2>&1 | tr -d '\r'; }
stop() { g sync > /dev/null; timeout 20 adb -s "${S}" emu kill > /dev/null 2>&1; sleep 25; }
boot() {
  "${E}" -port 5554 -avd test -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none "$@" > "${RUNNER_TEMP}/emu.log" 2>&1 &
  local t0=${SECONDS}
  for _ in $(seq 1 150); do [ "$(g getprop sys.boot_completed)" = 1 ] && break; sleep 2; done
  echo "booted in $((SECONDS - t0)) s with: $*"
}
check() { echo "RESULT $1: file=$(g 'cat /data/local/tmp/fhr-marker 2>/dev/null') setting=$(g settings get global fhr_marker) locale=$(g getprop persist.sys.locale)"; }
write() { g "echo $1 > /data/local/tmp/fhr-marker" > /dev/null; g settings put global fhr_marker "$1" > /dev/null; timeout 30 adb -s "${S}" root > /dev/null 2>&1; sleep 5; g setprop persist.sys.locale en-XA > /dev/null; }
stop
for opts in "-no-snapshot-load -no-snapshot-save -read-only" "-no-snapshot-load -no-snapshot-save"; do
  boot ${opts}; check "before-write [${opts}]"; write 1; check "after-write [${opts}]"; stop
  boot ${opts}; check "second-boot [${opts}]"; stop
done
boot -no-snapshot-save; check "snapshot-load-after-all"; stop
exit 0
