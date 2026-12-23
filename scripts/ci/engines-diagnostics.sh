# Sourced by scripts/ci/run-engines-selftest.sh: what ended the Maestro driver, and how much memory the emulator had (docs/CI.md, "Engine self-test: what ended the driver").
# Diagnostics only: nothing here changes the result of the step, so every command may fail. The emulator holds synthetic fixtures only; the lines kept are the system's own
# about processes and memory. Needs adb. Writes under RUNNER_TEMP.

DIAG_LOG="${RUNNER_TEMP:-/tmp}/engines-driver-logcat.txt"
DIAG_MEM="${RUNNER_TEMP:-/tmp}/engines-meminfo.txt"

# Who killed what, who died, who ran out of memory. Not the driver's own polling lines.
diag_filter() {
  grep --line-buffered -E "lowmemorykiller|[ /]lmkd|ActivityManager.*(Killing |has died|Force stopping|[Mm]aestro)|am_(kill|proc_died|low_memory|crash|anr)|AndroidRuntime.*(FATAL|Process:|Error|Exception)|Fatal signal|Out of memory|oom_reaper|oom-kill" || true
}

diag_meminfo() {
  adb shell cat /proc/meminfo 2> /dev/null | tr -d '\r' | grep -E '^(MemTotal|MemFree|MemAvailable|SwapTotal|SwapFree):' || true
}

diag_start() {
  : > "${DIAG_LOG}"
  : > "${DIAG_MEM}"
  echo "--- emulator memory at the start"; diag_meminfo
  ( adb logcat -b main,system,events,crash -v time 2> /dev/null | tr -d '\r' | diag_filter > "${DIAG_LOG}" ) > /dev/null 2>&1 &
  DIAG_LOG_PID=$!
  # One line every 5 s (at most 30 min): memory is free again by the time the failure is noticed.
  ( for _ in $(seq 1 360); do
      echo "$(date +%T) $(diag_meminfo | grep -E 'MemAvailable|SwapFree' | tr -s ' ' | tr '\n' ' ')"
      sleep 5
    done > "${DIAG_MEM}" ) > /dev/null 2>&1 &
  DIAG_MEM_PID=$!
}

diag_report() {
  echo "--- emulator memory when the flow failed"; diag_meminfo
  echo "--- memory while the flow ran (last 30 samples, host time)"; tail -30 "${DIAG_MEM}" 2> /dev/null || true
  echo "--- processes ended, killed or short of memory while the flow ran (last 60)"; tail -60 "${DIAG_LOG}" 2> /dev/null | cut -c1-260 || true
  echo "--- kernel out-of-memory lines (needs adb root)"; adb shell dmesg 2> /dev/null | tr -d '\r' | grep -iE 'lowmemory|oom|killed process|out of memory' | tail -20 | cut -c1-260 || true
  echo "--- the driver and the app still running (no maestro line: the driver is gone)"; adb shell ps -A 2> /dev/null | tr -d '\r' | grep -iE 'maestro|dev\.fhr' || true
}

diag_stop() {
  if [ -n "${DIAG_MEM_PID:-}" ]; then pkill -P "${DIAG_MEM_PID}" 2> /dev/null || true; kill "${DIAG_MEM_PID}" 2> /dev/null || true; fi
  if [ -n "${DIAG_LOG_PID:-}" ]; then pkill -P "${DIAG_LOG_PID}" 2> /dev/null || true; kill "${DIAG_LOG_PID}" 2> /dev/null || true; fi
}
