#!/usr/bin/env bash
# Bounded adb for the Android job (docs/CI.md, "A failed flow must fail fast"). Sourced by run-maestro.sh; defines install_bounded_adb, which puts a shim `adb`
# first in PATH. Every adb call then has a time limit, and once the device has stopped answering the later calls fail at once instead of each waiting.
# Why: PR #94, job 157556336901: the STORY-001 photos flow failed (a real assertion), then the step sat 28 minutes in the post-flow helpers (print-app-codes.sh,
# the diagnostics dump: `adb logcat -d`, `adb shell ...`, no limits) until the 40-minute action limit, and printed none of the evidence. A wedged emulator makes every
# unbounded adb call wait for ever; the Maestro run itself is bounded (timeout), these helpers were not.
#   ADB_CALL_TIMEOUT       seconds for a normal call (shell, logcat -d, exec-out, get-state ...), default 45
#   ADB_LONG_TIMEOUT       seconds for install, push, pull, wait-for-device, reboot, emu, default 240
#   ADB_BREAKER_AFTER      timeouts after which every further call fails at once with exit 124, default 3 (kill-server, start-server, devices, version and
#                          reconnect still run, so the harness can try to recover)
# A call that times out prints one ::warning (never the arguments, which can hold file names) and returns 124. Nothing else about adb's behaviour changes.
install_bounded_adb() {
  local real dir
  real="$(command -v adb)" || { echo "adb-bounded: adb not found, nothing installed"; return 0; }
  dir="${ADB_SHIM_DIR:-${RUNNER_TEMP:-/tmp}/adb-bounded}"
  mkdir -p "${dir}"
  rm -f "${dir}/timeouts"
  cat > "${dir}/adb" << 'SHIM'
#!/bin/sh
real="__REAL_ADB__"
state="__STATE__"
limit="${ADB_CALL_TIMEOUT:-45}"
long="${ADB_LONG_TIMEOUT:-240}"
after="${ADB_BREAKER_AFTER:-3}"
# skip global options (-s serial, -t id) to find the command
cmd=""; skip=0
for a in "$@"; do
  if [ "${skip}" = 1 ]; then skip=0; continue; fi
  case "${a}" in -s | -t | -H | -P | -L) skip=1 ;; -*) ;; *) cmd="${a}"; break ;; esac
done
case "${cmd}" in
  kill-server | start-server | devices | version | reconnect | help) exec "${real}" "$@" ;;
  install | install-multiple | push | pull | wait-for-device | reboot | emu | sync | bugreport) limit="${long}" ;;
esac
n="$(cat "${state}" 2> /dev/null || echo 0)"
if [ "${n}" -ge "${after}" ]; then exit 124; fi
timeout --kill-after=5 "${limit}" "${real}" "$@"
rc=$?
if [ "${rc}" = 124 ] || [ "${rc}" = 137 ]; then
  n=$((n + 1)); echo "${n}" > "${state}"
  echo "::warning title=adb call timed out::adb ${cmd:-?} did not answer within ${limit} s (timeout ${n} of ${after}); after ${after} the later adb calls fail at once so the job ends with its evidence" >&2
  rc=124
fi
exit "${rc}"
SHIM
  sed -i "s|__REAL_ADB__|${real}|; s|__STATE__|${dir}/timeouts|" "${dir}/adb"
  chmod +x "${dir}/adb"
  export PATH="${dir}:${PATH}"
  echo "adb-bounded: adb calls are limited to ${ADB_CALL_TIMEOUT:-45} s (${ADB_LONG_TIMEOUT:-240} s for install, push, pull, wait-for-device)"
}
