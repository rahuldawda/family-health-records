#!/usr/bin/env bash
# The whole script of the AVD set-up boot (docs/CI.md, "The AVD set-up boot"). The emulator booted; stop it here, with a limit, because the emulator
# action sends `adb emu kill` and then waits as long as the emulator holds its output open (job 159245971491: 6 min until the step timed out).
# Graceful first. Still running after AVD_STOP_WAIT seconds: warn, kill the emulator this job started (its console port), and do not cache that AVD.
# Exit 0: the boot itself succeeded, and a failed boot never gets here.
set -uo pipefail
port="${EMULATOR_PORT:-5554}"
wait_s="${AVD_STOP_WAIT:-90}"
emulator="(qemu-system[^ ]*|emulator/emulator) .*-port ${port}( |\$)"

timeout 30 adb -s "emulator-${port}" emu kill || echo "adb emu kill did not answer"
end=$((SECONDS + wait_s))
while pgrep -f "${emulator}" > /dev/null; do
  if [ "${SECONDS}" -ge "${end}" ]; then break; fi
  sleep 1
done
pgrep -f "${emulator}" > /dev/null || { echo "the emulator stopped"; exit 0; }

echo "::warning title=Emulator did not shut down::still running ${wait_s} s after 'adb emu kill'; killing it. This AVD is used by this job and not cached."
# Said first: whatever happens below, a forced stop is never cached.
echo "AVD_FORCED_STOP=1" >> "${GITHUB_ENV:?}"
pkill -TERM -f "${emulator}" || true
sleep 5
pkill -KILL -f "${emulator}" || true
# Its helpers would keep the step's output open too.
pkill -KILL -f '/emulator/(netsimd|[^ ]*crashpad_handler)' || true
# A killed emulator leaves its locks behind, and the next boot would refuse to start.
rm -rf "${HOME}"/.android/avd/*.avd/*.lock
exit 0
