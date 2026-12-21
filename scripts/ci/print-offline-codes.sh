#!/usr/bin/env bash
# Prints, in order, the app process's code-only offline_* log lines (offline_store_opened, offline_store_created, offline_wipe_done, ...): a time, the pid and the code, nothing else of the line.
# A script of its own (not a function of run-maestro.sh) because the `maestro` shim that calls it runs under `sh`, which does not pass exported bash functions on. Env: APP_ID (default dev.fhr.app), RUNNER_TEMP.
set -u
. "$(dirname "${BASH_SOURCE[0]}")/logcat-proof.sh"
app="${APP_ID:-dev.fhr.app}"
f="${RUNNER_TEMP:-/tmp}/logcat-offline.txt"
adb logcat -d -v threadtime > "${f}" 2> /dev/null || true
live="$(adb shell pidof "${app}" 2> /dev/null | tr -d '\r' || true)"
pids="$(logcat_app_pids "${f}" "${live}" | tr '\n' ' ')"
# shellcheck disable=SC2086
awk -v pids="$(printf '%s\n' ${pids} | paste -sd, -)" 'BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 } ($3 in ok) && match($0, /offline_[a-z_]+/) { print $2 " pid " $3 " " substr($0, RSTART, RLENGTH) }' "${f}" | head -n 60 || true
rm -f "${f}"
