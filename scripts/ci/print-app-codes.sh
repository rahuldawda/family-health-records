#!/usr/bin/env bash
# Prints, in order, the code-only log tokens of the app's own process that match a pattern (default: upload_<code>): a time, the pid and the token, nothing else of the line.
# A script of its own because the `maestro` shim that calls it runs under `sh`, which does not pass exported bash functions on. Env: APP_ID (default dev.fhr.app), RUNNER_TEMP.
# Usage: print-app-codes.sh [ERE pattern]
set -u
. "$(dirname "${BASH_SOURCE[0]}")/logcat-proof.sh"
app="${APP_ID:-dev.fhr.app}"
pat="${1:-upload_[a-z0-9_]+}"
f="${RUNNER_TEMP:-/tmp}/logcat-codes.txt"
adb logcat -d -v threadtime > "${f}" 2> /dev/null || true
live="$(adb shell pidof "${app}" 2> /dev/null | tr -d '\r' || true)"
pids="$(logcat_app_pids "${f}" "${live}" | tr '\n' ' ')"
# shellcheck disable=SC2086
awk -v pids="$(printf '%s\n' ${pids} | paste -sd, -)" -v pat="${pat}" 'BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 } ($3 in ok) && match($0, pat) { print $2 " pid " $3 " " substr($0, RSTART, RLENGTH) }' "${f}" | head -n 60 || true
rm -f "${f}"
