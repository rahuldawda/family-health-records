#!/usr/bin/env bash
# PROOF BRANCH ONLY, never merged. Repeats: boot from the cached snapshot, install, the first two steps of the engine self-test flow. Records why the adb
# transport leaves state "device": `adb get-state` once a second, the adb server's own log (ADB_TRACE), adbd lines from the guest, Maestro's exception.
set -uo pipefail
: "${APK_PATH:?}"
OUT="${RUNNER_TEMP}/loop"; mkdir -p "${OUT}"
E="${ANDROID_HOME}/emulator/emulator"
S=emulator-5554
SLOG="/tmp/adb.$(id -u).log"
FLOW="${OUT}/flow.yaml"
printf 'appId: dev.fhr.app\n---\n- launchApp:\n    clearState: true\n- extendedWaitUntil:\n    visible:\n      id: signin-google\n    timeout: 30000\n' > "${FLOW}"
now() { date -u +%T.%3N; }
g() { timeout 20 adb -s "${S}" shell "$@" 2>&1 | tr -d '\r'; }

adb -s "${S}" emu kill > /dev/null 2>&1; sleep 15
adb kill-server > /dev/null 2>&1; ADB_TRACE=transport,adb adb start-server > /dev/null 2>&1

fails=0; drops=0
for n in $(seq 1 40); do
  [ "${SECONDS}" -lt 2400 ] || break
  # odd: the adb server keeps running across the boot (the self-test's boot is the job's third); even: no server when the emulator starts (the job's first boot).
  if [ $((n % 2)) = 1 ]; then variant=server-kept; else variant=server-fresh; adb kill-server > /dev/null 2>&1; fi
  off=$(stat -c %s "${SLOG}" 2> /dev/null || echo 0)
  t_launch=$(now)
  "${E}" -port 5554 -avd test -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -no-snapshot-save > "${OUT}/emu.log" 2>&1 &
  EMU=$!
  for _ in $(seq 1 120); do grep -q "Successfully loaded snapshot" "${OUT}/emu.log" && break; sleep 0.5; done
  t_snap=$(now)
  [ "${variant}" = server-fresh ] && ADB_TRACE=transport,adb adb start-server > /dev/null 2>&1
  : > "${OUT}/states.txt"
  ( while :; do echo "$(now) $(timeout 3 adb -s "${S}" get-state 2>&1 | tr -d '\r' | tail -1)"; sleep 1; done ) >> "${OUT}/states.txt" &
  MON=$!
  for _ in $(seq 1 90); do [ "$(g getprop sys.boot_completed)" = 1 ] && break; sleep 2; done
  t_boot=$(now)
  g input keyevent 82 > /dev/null
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do g settings put global "$k" 0.0 > /dev/null; done
  timeout 120 adb -s "${S}" install -r "${APK_PATH}" > "${OUT}/install.txt" 2>&1
  t_inst=$(now)
  adbd0=$(g pidof adbd); up=$(g cat /proc/uptime | cut -d' ' -f1); guest=$(g date +%s); host=$(date +%s)
  marker=$(mktemp)
  timeout 120 maestro test --debug-output "${OUT}/debug" "${FLOW}" > "${OUT}/maestro.txt" 2>&1; rc=$?
  t_end=$(now)
  sleep 3
  kill "${MON}" 2> /dev/null; wait "${MON}" 2> /dev/null
  changes=$(awk '{t=$1; $1=""; if ($0!=p) {printf "%s%s | ", t, $0; p=$0}}' "${OUT}/states.txt")
  adbd1=$(g pidof adbd)
  echo "ITER ${n} ${variant} rc=${rc} launch=${t_launch} snap=${t_snap} boot=${t_boot} installed=${t_inst} end=${t_end} adbd=${adbd0}/${adbd1} guest_uptime=${up} host_s=${host} guest_s=${guest}"
  echo "ITER ${n} states: ${changes}"
  [ "${rc}" = 0 ] || fails=$((fails + 1))
  # Not "device" after the boot finished is a drop; while booting it is normal.
  late=$(awk -v b="${t_boot}" '$1>b && $2!="device"' "${OUT}/states.txt" | wc -l)
  [ "${late}" -gt 0 ] && drops=$((drops + 1))
  if [ "${rc}" != 0 ] || [ "${late}" -gt 0 ] || [ "${n}" -le 2 ]; then
    echo "::group::ITER ${n} evidence (rc=${rc}, samples not device after boot: ${late})"
    echo "--- adb server log"; tail -c +$((off + 1)) "${SLOG}" 2> /dev/null | grep -aiE 'offline|online|kick|reset|terminat|CNXN|AUTH|fail|error|destroy|register|closing' | grep -avE 'A_WRTE|A_OKAY' | cut -c1-260 | head -150
    echo "--- guest adbd (logcat -b all)"; timeout 30 adb -s "${S}" logcat -d -b all -v time 2>&1 | grep -aE 'adbd|AdbDebuggingManager|AdbService|UsbDeviceManager|time changed|Setting time|TimeDetector' | grep -v Maestro | cut -c1-240 | tail -60
    echo "--- maestro"; tail -5 "${OUT}/maestro.txt"
    f=$(find "${OUT}/debug" "${HOME}/.maestro/tests" -name maestro.log -newer "${marker}" 2> /dev/null | head -1)
    if [ -n "${f}" ]; then grep -aE -A14 'Exception|Caused by|ERROR|FAILED' "${f}" | grep -vE '<node|<hierarchy' | cut -c1-300 | head -80; else echo "(no maestro.log)"; fi
    echo "::endgroup::"
  fi
  rm -f "${marker}"; rm -rf "${OUT}/debug"
  timeout 20 adb -s "${S}" emu kill > /dev/null 2>&1
  for _ in $(seq 1 30); do kill -0 "${EMU}" 2> /dev/null || break; sleep 1; done
  kill -9 "${EMU}" 2> /dev/null; wait "${EMU}" 2> /dev/null
  echo "SUMMARY after ${n}: flow failures ${fails}, iterations with a drop after boot ${drops}"
done
exit 0
