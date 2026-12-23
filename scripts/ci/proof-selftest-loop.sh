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

fails=0; declare -A total dropped
"${E}" -help-debug-tags 2>&1 | grep -i adb
for n in $(seq 1 90); do
  [ "${SECONDS}" -lt 2400 ] || break
  # odd: the adb server keeps running across the boot (the self-test's boot is the job's third); even: no server when the emulator starts (the job's first boot).
  case $((n % 3)) in 1) variant=flow ;; 2) variant=idle ;; 0) variant=cold ;; esac
  load=""; [ "${variant}" = cold ] && load="-no-snapshot-load"
  off=$(stat -c %s "${SLOG}" 2> /dev/null || echo 0)
  t_launch=$(now)
  # ${load} is empty or one word
  "${E}" -port 5554 -avd test -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -no-snapshot-save ${load} -debug adb,adbserver \
    > >(while IFS= read -r l; do printf '%s %s\n' "$(now)" "$l"; done > "${OUT}/emu.log") 2>&1 &
  EMU=$!
  [ "${variant}" = cold ] || for _ in $(seq 1 120); do grep -q "Successfully loaded snapshot" "${OUT}/emu.log" && break; sleep 0.5; done
  t_snap=$(now)
  : > "${OUT}/states.txt"
  ( while :; do echo "$(now) $(timeout 3 adb -s "${S}" get-state 2>&1 | tr -d '\r' | tail -1)"; sleep 1; done ) >> "${OUT}/states.txt" &
  MON=$!
  for _ in $(seq 1 150); do [ "$(g getprop sys.boot_completed)" = 1 ] && break; sleep 2; done
  t_boot=$(now)
  g input keyevent 82 > /dev/null
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do g settings put global "$k" 0.0 > /dev/null; done
  g logcat -G 16M > /dev/null
  timeout 120 adb -s "${S}" install -r "${APK_PATH}" > "${OUT}/install.txt" 2>&1
  t_inst=$(now)
  adbd0=$(g pidof adbd); up=$(g cat /proc/uptime | cut -d' ' -f1); guest=$(g date +%s); host=$(date +%s)
  marker=$(mktemp)
  rc=0
  if [ "${variant}" = flow ]; then
    timeout 120 maestro test --debug-output "${OUT}/debug" "${FLOW}" > "${OUT}/maestro.txt" 2>&1; rc=$?
  else
    sleep 40 # observation window only: the drops seen so far were 27 to 34 s after the snapshot load
  fi
  t_end=$(now)
  sleep 3
  kill "${MON}" 2> /dev/null; wait "${MON}" 2> /dev/null
  changes=$(awk '{t=$1; $1=""; if ($0!=p) {printf "%s%s | ", t, $0; p=$0}}' "${OUT}/states.txt")
  adbd1=$(g pidof adbd)
  tail -c +$((off + 1)) "${SLOG}" 2> /dev/null > "${OUT}/server.log"
  drop=$(grep -a 'connection terminated' "${OUT}/server.log" | awk '{print $2}' | tr '\n' ' ')
  total[$variant]=$(( ${total[$variant]:-0} + 1 ))
  [ -n "${drop}" ] && dropped[$variant]=$(( ${dropped[$variant]:-0} + 1 ))
  echo "ITER ${n} ${variant} rc=${rc} launch=${t_launch} snap=${t_snap} boot=${t_boot} installed=${t_inst} end=${t_end} adbd=${adbd0}/${adbd1} guest_uptime=${up} drop=${drop:-none}"
  echo "ITER ${n} states: ${changes}"
  [ "${rc}" = 0 ] || fails=$((fails + 1))
  if [ -n "${drop}" ] && [ "${dropped[$variant]:-0}" -le 4 ]; then
    first=${drop%% *}
    lo=$(date -u -d "${first:0:8} 4 seconds ago" +%T); hi=$(date -u -d "${first:0:8} 2 seconds" +%T)
    echo "::group::ITER ${n} evidence (${variant}, drop at ${first})"
    echo "--- guest logcat -b all, ${lo} to ${hi}"
    timeout 60 adb -s "${S}" logcat -d -b all -v time 2> /dev/null | awk -v a="${lo}" -v b="${hi}" '{t=substr($2,1,8)} t>=a && t<=b' | grep -avE 'auditd|avc:|Maestro' | cut -c1-200 | head -250
    echo "--- emulator log, ${lo} to ${hi}"; awk -v a="${lo}" -v b="${hi}" '{t=substr($1,1,8)} t>=a && t<=b' "${OUT}/emu.log" | cut -c1-220 | head -80
    echo "--- emulator log, adb lines"; grep -ai adb "${OUT}/emu.log" | grep -v 'public key' | cut -c1-220 | tail -30
    echo "::endgroup::"
  fi
  rm -f "${marker}"; rm -rf "${OUT}/debug"
  timeout 20 adb -s "${S}" emu kill > /dev/null 2>&1
  for _ in $(seq 1 30); do kill -0 "${EMU}" 2> /dev/null || break; sleep 1; done
  kill -9 "${EMU}" 2> /dev/null; wait "${EMU}" 2> /dev/null
  echo "SUMMARY after ${n}: flow failures ${fails}; drops flow ${dropped[flow]:-0}/${total[flow]:-0}, idle ${dropped[idle]:-0}/${total[idle]:-0}, cold ${dropped[cold]:-0}/${total[cold]:-0}"
done
exit 0
