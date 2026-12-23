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
adb version | head -2; maestro test --help 2>&1 | grep -iE "reinstall|driver|verbose"
for n in $(seq 1 150); do
  [ "${SECONDS}" -lt 5200 ] || break
  # odd: the adb server keeps running across the boot (the self-test's boot is the job's third); even: no server when the emulator starts (the job's first boot).
  case $((n % 3)) in 1) variant=flow ;; 2) variant=late ;; 0) variant=cold ;; esac
  load=""; [ "${variant}" = cold ] && load="-no-snapshot-load"
  off=$(stat -c %s "${SLOG}" 2> /dev/null || echo 0)
  t_launch=$(now)
  # ${load} is empty or one word
  "${E}" -port 5554 -avd test -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -no-snapshot-save ${load} -debug adb,adbserver \
    > >(while IFS= read -r l; do printf '%s %s\n' "$(now)" "$l"; done > "${OUT}/emu.log") 2>&1 &
  EMU=$!
  [ "${variant}" = cold ] || for _ in $(seq 1 120); do grep -q "Successfully loaded snapshot" "${OUT}/emu.log" && break; sleep 0.5; done
  t_snap=$(now); s_snap=${SECONDS}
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
  # "late": the same flow, started 60 s after the snapshot load, to see whether the drop needs Maestro AND the first minute, or Maestro alone
  [ "${variant}" = late ] && while [ $((SECONDS - s_snap)) -lt 60 ]; do sleep 1; done
  rc=0
  t_flow=$(now)
  timeout 120 maestro test --debug-output "${OUT}/debug" "${FLOW}" > "${OUT}/maestro.txt" 2>&1; rc=$?
  t_end=$(now)
  sleep 3
  kill "${MON}" 2> /dev/null; wait "${MON}" 2> /dev/null
  changes=$(awk '{t=$1; $1=""; if ($0!=p) {printf "%s%s | ", t, $0; p=$0}}' "${OUT}/states.txt")
  adbd1=$(g pidof adbd)
  tail -c +$((off + 1)) "${SLOG}" 2> /dev/null > "${OUT}/server.log"
  drop=$(grep -a 'connection terminated' "${OUT}/server.log" | awk '{print $2}' | tr '\n' ' ')
  total[$variant]=$(( ${total[$variant]:-0} + 1 ))
  [ -n "${drop}" ] && dropped[$variant]=$(( ${dropped[$variant]:-0} + 1 ))
  echo "ITER ${n} ${variant} rc=${rc} launch=${t_launch} snap=${t_snap} boot=${t_boot} installed=${t_inst} flow=${t_flow} since_snap=$((SECONDS - s_snap)) end=${t_end} adbd=${adbd0}/${adbd1} guest_uptime=${up} drop=${drop:-none}"
  echo "ITER ${n} states: ${changes}"
  [ "${rc}" = 0 ] || fails=$((fails + 1))
  if [ -n "${drop}" ] && [ "${dropped[$variant]:-0}" -le 3 ]; then
    first=${drop%% *}
    lo=$(date -u -d "${first:0:8} 3 seconds ago" +%T); hi=$(date -u -d "${first:0:8} 1 seconds" +%T)
    echo "::group::ITER ${n} evidence (${variant}, drop at ${first})"
    echo "--- guest logcat -b all, ${lo} to ${hi} (the last 150 matching lines)"
    timeout 60 adb -s "${S}" logcat -d -b all -v time 2> /dev/null | awk -v a="${lo}" -v b="${hi}" '{t=substr($2,1,8)} t>=a && t<=b' | grep -aE 'adbd|am_|ActivityManager|PackageManager|Zygote|lmkd|lowmemory|instrument|AndroidRuntime|libc |DEBUG|init |kernel|maestro' | grep -avE 'auditd|avc:|dvm_lock|Cannot suspend|AppsFilter' | cut -c1-200 | tail -150
    echo "--- adb server log before the drop"; awk '/connection terminated/{exit} {print}' "${OUT}/server.log" | grep -avE 'A_WRTE|A_OKAY' | cut -c1-240 | tail -60
    echo "--- maestro.log, ${lo} to ${hi}"
    f=$(find "${OUT}/debug" "${HOME}/.maestro/tests" -name maestro.log -newer "${marker}" 2> /dev/null | head -1)
    [ -n "${f}" ] && awk -v a="${lo}" -v b="${hi}" '{t=substr($1,1,8)} t>=a && t<=b' "${f}" | grep -v '^\s*at ' | cut -c1-220 | head -60
    echo "::endgroup::"
  fi
  rm -f "${marker}"; rm -rf "${OUT}/debug"
  timeout 20 adb -s "${S}" emu kill > /dev/null 2>&1
  for _ in $(seq 1 30); do kill -0 "${EMU}" 2> /dev/null || break; sleep 1; done
  kill -9 "${EMU}" 2> /dev/null; wait "${EMU}" 2> /dev/null
  echo "SUMMARY after ${n}: flow failures ${fails}; drops flow ${dropped[flow]:-0}/${total[flow]:-0}, late ${dropped[late]:-0}/${total[late]:-0}, cold ${dropped[cold]:-0}/${total[cold]:-0}"
done
exit 0
