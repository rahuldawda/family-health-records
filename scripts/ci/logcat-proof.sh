#!/usr/bin/env bash
# Logcat proof for security finding M-86-1 (STORY-096 AC4): after the error-boundary flow crashes the E2E build on purpose with synthetic
# health-like text, the app's own log lines must not hold that text. Sourced by run-maestro.sh (defines functions only).
#   logcat_app_pids <logcat-file> <live-pids>   the process ids of the app: the live ones plus every "Start proc <pid>:dev.fhr.app" the system logged
#   logcat_leaks <logcat-file> <pid>...         counts the app's lines that hold the text; prints the line number, the tag and a masked shape of the line (hits replaced by <HIT>, digits by #), never the line itself
# Only lines written BY the app's process count: the system logs the deep link itself (ActivityTaskManager "START ... dat=fhr-e2e://crash?message=Hemoglobin..."),
# and that line is not a leak. Needs `adb logcat -d -v threadtime` format: "MM-DD HH:MM:SS.mmm PID TID L TAG: message".
# Patterns (extended regex): the words of the synthetic text, the unit, and a number next to them. A bare "182" or "13.2" is not searched for on its own
# (build numbers and sizes would fail the proof for no reason); the number counts when it follows the word or the unit.
LOGCAT_LEAK_PATTERN='Hemoglobin|Cholesterol|g/dL|13[.]2 *g|Hemoglobin.{0,12}13[.]2|Cholesterol.{0,12}182'

logcat_app_pids() { # $1: file, $2: space-separated live pids (may be empty)
  { printf '%s\n' ${2:-} | grep -E '^[0-9]+$' || true
    grep -oE 'Start proc [0-9]+:dev\.fhr\.app' "$1" | grep -oE '[0-9]+' || true; } | sort -un
}

logcat_leaks() { # $1: file, then pids. Prints "line N tag T" per leaking line; exit 0 when there are none, 1 when any, 2 when it had no pid to look at
  local f="$1"; shift
  [ "$#" -gt 0 ] || { echo "logcat-proof: no pid for dev.fhr.app, so nothing was checked" >&2; return 2; }
  local pids; pids="$(printf '%s\n' "$@" | paste -sd, -)"
  local hits
  hits="$(awk -v pids="${pids}" -v pat="${LOGCAT_LEAK_PATTERN}" '
    BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 }
    ($3 in ok) && $0 ~ pat {
      tag = $6; sub(/:$/, "", tag)
      # What shape the line has, without its content: the message with every hit replaced by <HIT>, every other digit by #, cut at 200 characters.
      m = $0; sub(/^[^:]*:[^:]*:[^:]*:/, "", m); while (match(m, pat)) m = substr(m, 1, RSTART - 1) "<HIT>" substr(m, RSTART + RLENGTH)
      gsub(/[0-9]/, "#", m); print "line " NR " tag " tag " shape: " substr(m, 1, 200) }' "${f}")"
  if [ -n "${hits}" ]; then printf '%s\n' "${hits}"; return 1; fi
  return 0
}
