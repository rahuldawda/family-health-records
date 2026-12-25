#!/usr/bin/env bash
# Logcat proof for security finding M-86-1 (STORY-096 AC4): after the error-boundary flow crashes the E2E build on purpose with synthetic
# health-like text, the app's own log lines must not hold that text. Sourced by run-maestro.sh (defines functions only).
#   logcat_app_pids <logcat-file> <live-pids>   the process ids of the app: the live ones plus every "Start proc <pid>:dev.fhr.app" the system logged
#   logcat_leaks <logcat-file> <pid>...         counts the app's lines that hold the text; prints the line number, the tag and a masked shape of the line (hits replaced by <HIT>, digits by #), never the line itself
#   logcat_app_holds <logcat-file> <live-pids> <string>...   counts the app's lines that hold any of the strings (fixed strings); prints the count only
#   logcat_hashes <logcat-file> <list-file>...   no line of the log holds any hash of the lists (one 64-hex hash per line); a hash is never printed
# A check that had nothing to look for or nothing to look at is not a pass (exit 2): no pid, an empty log, no line of the app, an empty or malformed list.
# Only lines written BY the app's process count: the system logs the deep link itself (ActivityTaskManager "START ... dat=fhr-e2e://crash?message=Hemoglobin..."),
# and that line is not a leak. Needs `adb logcat -d -v threadtime` format: "MM-DD HH:MM:SS.mmm PID TID L TAG: message".
# Patterns (extended regex): the words of the synthetic text, the unit, and a number next to them. A bare "182" or "13.2" is not searched for on its own
# (build numbers and sizes would fail the proof for no reason); the number counts when it follows the word or the unit.
# L-B3-1 (security): also `PRAGMA key` (any case), and any run of 64 or more hex characters (the offline store's key; a native SQL error line could carry it). The hex
# run is tested in awk (a loop over the runs), not with a {64} interval, which not every awk supports.
LOGCAT_LEAK_PATTERN='Hemoglobin|Cholesterol|g/dL|13[.]2 *g|Hemoglobin.{0,12}13[.]2|Cholesterol.{0,12}182|[Pp][Rr][Aa][Gg][Mm][Aa] +[Kk][Ee][Yy]'

logcat_app_pids() { # $1: file, $2: space-separated live pids (may be empty)
  { printf '%s\n' ${2:-} | grep -E '^[0-9]+$' || true
    grep -oE 'Start proc [0-9]+:dev\.fhr\.app' "$1" | grep -oE '[0-9]+' || true; } | sort -un
}

logcat_leaks() { # $1: file, then pids. Prints "line N tag T" per leaking line; exit 0 when there are none, 1 when any, 2 when it had no pid or no line of the app to look at
  local f="$1"; shift
  [ "$#" -gt 0 ] || { echo "logcat-proof: no pid for dev.fhr.app, so nothing was checked" >&2; return 2; }
  local pids; pids="$(printf '%s\n' "$@" | paste -sd, -)"
  logcat_has_app_line "${f}" "${pids}" || { echo "logcat-proof: the log holds no line of dev.fhr.app, so nothing was checked" >&2; return 2; }
  local hits
  hits="$(awk -v pids="${pids}" -v pat="${LOGCAT_LEAK_PATTERN}" '
    function hexrun(t,   r) { r = t; while (match(r, /[0-9a-fA-F]+/)) { if (RLENGTH >= 64) return 1; r = substr(r, RSTART + RLENGTH) } return 0 }
    BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 }
    ($3 in ok) && ($0 ~ pat || hexrun($0)) {
      tag = $6; sub(/:$/, "", tag)
      # What shape the line has, without its content: the message with every hit replaced by <HIT>, every 64-hex run by <HEX>, every other digit by #, cut at 200 characters.
      m = $0; sub(/^[^:]*:[^:]*:[^:]*:/, "", m)
      while (match(m, pat)) m = substr(m, 1, RSTART - 1) "<HIT>" substr(m, RSTART + RLENGTH)
      out = ""; r = m
      while (match(r, /[0-9a-fA-F]+/)) { out = out substr(r, 1, RSTART - 1) (RLENGTH >= 64 ? "<HEX>" : substr(r, RSTART, RLENGTH)); r = substr(r, RSTART + RLENGTH) }
      m = out r
      gsub(/[0-9]/, "#", m); print "line " NR " tag " tag " shape: " substr(m, 1, 200) }' "${f}")"
  if [ -n "${hits}" ]; then printf '%s\n' "${hits}"; return 1; fi
  return 0
}

logcat_has_app_line() { # $1: file, $2: comma-separated pids
  awk -v pids="$2" 'BEGIN { n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 } ($3 in ok) { found = 1; exit } END { exit !found }' "$1" 2> /dev/null
}

logcat_app_holds() { # $1: file, $2: space-separated live pids (may be empty), then the strings. Exit 0: no line of the app holds one; 1: some do; 2: nothing was checked
  local f="$1" live="$2" s pids n; shift 2
  [ "$#" -gt 0 ] || { echo "logcat-proof: no string to look for, so nothing was checked"; return 2; }
  for s in "$@"; do [ -n "${s}" ] || { echo "logcat-proof: an empty string to look for, so nothing was checked"; return 2; }; done
  [ -s "${f}" ] || { echo "logcat-proof: the log is empty, so nothing was checked"; return 2; }
  pids="$(logcat_app_pids "${f}" "${live}" | paste -sd, -)"
  [ -n "${pids}" ] && logcat_has_app_line "${f}" "${pids}" || { echo "logcat-proof: the log holds no line of dev.fhr.app, so nothing was checked"; return 2; }
  n="$(STRINGS="$(printf '%s\n' "$@")" awk -v pids="${pids}" '
    BEGIN { nm = split(ENVIRON["STRINGS"], m, "\n"); n = split(pids, a, ","); for (i = 1; i <= n; i++) ok[a[i]] = 1 }
    ($3 in ok) { for (i = 1; i <= nm; i++) if (m[i] != "" && index($0, m[i])) { k++; break } }
    END { print k + 0 }' "${f}")"
  echo "logcat-proof: app process id(s) ${pids}; lines from the app that hold one of the strings: ${n}"
  [ "${n}" = 0 ]
}

logcat_hashes() { # $1: file, then list files. Exit 0: no hash in the log; 1: one is; 2: nothing was checked
  local f="$1" list; shift
  [ -s "${f}" ] || { echo "::error title=The hash check could not run::the recorded log is empty, so nothing was checked"; return 2; }
  [ "$#" -gt 0 ] || { echo "::error title=The hash check could not run::no list of hashes, so nothing was checked"; return 2; }
  for list in "$@"; do
    if [ ! -s "${list}" ] || grep -qvE '^[0-9a-f]{64}$' "${list}"; then
      echo "::error title=The hash check could not run::a list of hashes is empty or malformed, so nothing was checked"; return 2
    fi
  done
  for list in "$@"; do
    if grep -qiF -f "${list}" "${f}"; then echo "::error title=A file hash is in the log::a hash of the fixture is in logcat (not printed)"; return 1; fi
  done
}

# STORY-108 (S5-A12): text of a synthetic report in the WHOLE of logcat. Every line that holds a marker fails, unless the process that wrote it is Maestro's on-device driver (it prints the nodes of the screen it reads).
#   logcat_marked <logcat-file> <start-mark> <end-mark> <ps-file> <marker>...
# <logcat-file>: `adb logcat -d -v threadtime`; <start-mark>, <end-mark>: lines the caller wrote with `log` right after clearing and right before the dump (neither inside the other); <ps-file>: the output of
# `adb shell ps -A -o PID,UID,NAME`, appended again and again while the test ran (Maestro removes its driver when it closes, so one look afterwards no longer lists it); markers are fixed strings.
# A writer is told by its pid alone, never by the tag or the text of its line: it is the driver only when the system logged `Start proc <pid>:dev.mobile.maestro[.test]/u0a<n>` before the line (with no such line in the log: ps listed the pid
# under that exact name), the log starts no other package under that pid, ps never listed the pid under a second name, and it is no pid of the app. With no ps sample at all nothing passes (exit 2). Exit 0: no hit but the driver's; 1: a hit by anyone else; 2: nothing was checked (empty log, start mark gone
# because the buffer rotated, end mark missing, or no process of the app in the log). Prints the failing lines themselves: use it for synthetic fixtures only.
logcat_marked() {
  local f="$1" mark="$2" end="$3" ps="$4"; shift 4
  [ "$#" -gt 0 ] && [ -s "${f}" ] || { echo "logcat-proof: the log is empty or no marker was given, so nothing was checked"; return 2; }
  MARK="${mark}" END_MARK="${end}" MARKERS="$(printf '%s\n' "$@")" awk '
    function driver(n) { return n == "dev.mobile.maestro" || n == "dev.mobile.maestro.test" }
    function app(n) { return n == "dev.fhr.app" || index(n, "dev.fhr.app:") == 1 }
    function shape(msg,   i, p) { for (i = 1; i <= nm; i++) while ((p = index(msg, m[i]))) msg = substr(msg, 1, p - 1) "<HIT>" substr(msg, p + length(m[i])); gsub(/[0-9]/, "#", msg); return substr(msg, 1, 200) }
    BEGIN { nm = split(ENVIRON["MARKERS"], m, "\n"); while (nm && m[nm] == "") nm--; mark = ENVIRON["MARK"]; endmark = ENVIRON["END_MARK"] }
    part == 1 {
      if ($1 ~ /^[0-9]+$/ && NF >= 3) {
        sampled = 1
        # a process just forked and not yet named by the system: it is nobody yet, and the next sample names it (same pid, so nothing is excused by this)
        if ($3 ~ /^(zygote|zygote64|usap32|usap64|<pre-initialized>)$/) next
        # ps shows the kernel name of a process, only the last 15 letters of the full one, while it has no command line to read (it starts or ends; job 159353623160), and may print it in square brackets (job 159747253163). Such a row says nothing
        # of its own: it is no second name and proves nobody. The full name or a Start proc line must still name the driver.
        if ($3 == ".mobile.maestro" || $3 == "[.mobile.maestro]") next
        if (($1 in live) && live[$1] != $3) two[$1] = 1
        if (!($1 in live)) { live[$1] = $3; uid[$1] = $2; names[$1] = $3 } else if (index(" " names[$1] " ", " " $3 " ") == 0) names[$1] = names[$1] " " $3
        if (app($3)) isapp[$1] = 1
      }
      next
    }
    part == 2 {
      if (index($0, mark)) marked = 1
      if (marked && index($0, endmark)) ended = 1
      if ($3 ~ /^[0-9]+$/) wrote[$3] = 1
      if (match($0, /Start proc [0-9]+:[^ \/]+\/[^ ]+/)) {
        starts++; t = substr($0, RSTART, RLENGTH); sub(/^Start proc [0-9]+:/, "", t); sub(/\/.*/, "", t); if (!(t in startname)) { startname[t] = 1; if (++nstart <= 20) startlist = startlist " " t }
        s = substr($0, RSTART + 11, RLENGTH - 11); pid = s; sub(/:.*/, "", pid); s = substr(s, length(pid) + 2); name = s; sub(/\/.*/, "", name); u = s; sub(/^[^\/]*\//, "", u)
        if (app(name)) { isapp[pid] = 1; appstarted = 1 }
        if (driver(name) && u ~ /^u0a[0-9]+$/ && $6 ~ /^ActivityManager:?$/) { if (!(pid in from)) from[pid] = FNR } else if (!driver(name)) other[pid] = 1
        if (!(pid in who)) who[pid] = name "/" u; else if (index(who[pid], name "/") != 1) who[pid] = who[pid] " then " name "/" u
      }
      next
    }
    {
      hit = ""; for (i = 1; i <= nm; i++) if (index($0, m[i])) hit = hit " [" m[i] "]"
      if (hit == "") next
      pid = ($3 ~ /^[0-9]+$/) ? $3 : ""
      ok = pid != "" && !(pid in other) && !(pid in isapp) && !(pid in two) && (!(pid in live) || driver(live[pid])) && ((pid in from) ? from[pid] < FNR : (pid in live))
      tag = $6; sub(/:$/, "", tag)
      if (ok) { excused++; if (sample == "") { msg = $0; sub(/^[^:]*:[^:]*:[^:]*:/, "", msg); sample = "tag " tag " shape:" shape(msg) } next }
      bad++
      if (++shown <= 10) {
        name = (pid in who) ? who[pid] : (pid in live) ? names[pid] "/" uid[pid] : "unknown"
        if ((pid in who) && (pid in two)) name = name " (ps: " names[pid] ")"
        if (name == "unknown") unknown = 1
        print "hit" hit " time=" $1 " " $2 " pid=" (pid == "" ? "?" : pid) " process=" name " tag=" tag
        if ($0 !~ /eyJ|Bearer/) print "  " substr($0, 1, 600)
      }
    }
    END {
      if (!nm) { print "logcat-proof: every marker was empty, so nothing was checked"; exit 2 }
      found = appstarted; for (p in live) if (app(live[p]) && (p in wrote)) found = 1
      if (excused) print "NOTE: " excused " lines by the test driver (dev.mobile.maestro) hold report text; " (bad ? bad " by other processes" : "none by any other process") ". One of them: " sample
      # an unproven writer: say what the log and the samples held, so the next run explains itself
      if (unknown) print "logcat-proof: the log holds " starts + 0 " Start proc line(s), for:" (nstart ? startlist : " none") "; start mark " (marked ? "present" : "not in the log") "; ps samples " (sampled ? "were taken" : "are empty")
      if (bad) { print "logcat-proof: " bad " line(s) with report text were not written by the test driver"; exit 1 }
      if (!sampled) { print "logcat-proof: no ps sample was taken, so who wrote the log could not be checked"; exit 2 }
      if (!marked) { print "logcat-proof: the start mark is not in the log (the buffer rotated), so the whole look was not checked"; exit 2 }
      if (!ended) { print "logcat-proof: the end mark is not in the log (it was cut off), so the whole look was not checked"; exit 2 }
      if (!found) { print "logcat-proof: no process of dev.fhr.app in the log, so nothing was checked"; exit 2 }
    }' part=1 "${ps}" part=2 "${f}" part=3 "${f}"
}

# The log recorded as a stream (STORY-108, STORY-009): one dump at the end loses lines when the buffer is cleared or rotates while a flow runs.
#   logcat_stream_start <file>                starts `adb logcat -v threadtime` into <file> (its stderr into <file>.err) and prints the pid. The call limit of adb-bounded.sh is raised for this one call.
#   logcat_stream_mark <file> <mark> [tries]  writes <mark> with `log` until it is in <file> (one try a second, default 30); 2 when it never arrives
#   logcat_stream_check <file> <pid>          2 when the stream is not running any more, or logcat or the system said that lines were lost. The wording of those notices is not verified on a device.
#   logcat_stream_stop <pid>                  ends the stream and every process under it (the adb shim keeps `timeout` and adb as children); never fails
logcat_stream_start() {
  : > "$1"; : > "$1.err"
  ADB_CALL_TIMEOUT="${LOGCAT_STREAM_SECONDS:-1800}" adb logcat -v threadtime > "$1" 2> "$1.err" < /dev/null &
  echo "$!"
}

logcat_stream_mark() {
  local i=0
  while [ "${i}" -lt "${3:-30}" ]; do
    adb shell log -t FhrCheck "$2" < /dev/null > /dev/null 2>&1 || true
    sleep 1
    grep -qF -- "$2" "$1" && return 0
    i=$((i + 1))
  done
  echo "logcat-proof: the mark did not arrive in the recorded log within ${3:-30} tries"
  return 2
}

logcat_stream_check() {
  kill -0 "$2" 2> /dev/null || { echo "logcat-proof: the log stream is not running any more, so lines may be missing"; return 2; }
  if grep -qiE 'unexpected EOF' "$1.err" \
    || grep -qE '^(logcat: )?read: unexpected EOF|^[0-9]{2}-[0-9]{2} [0-9:.]+ +[0-9]+ +[0-9]+ [A-Z] (liblog|logd) *: .*[0-9]+ (messages?|lines?) dropped|^[0-9]{2}-[0-9]{2} [0-9:.]+ +[0-9]+ +[0-9]+ [A-Z] chatty *: .* expire [0-9]+ lines?' "$1"; then
    echo "logcat-proof: logcat said that lines were lost, so the whole log was not checked"
    return 2
  fi
}

logcat_tree() { local c; echo "$1"; for c in $(ps -o pid= --ppid "$1" 2> /dev/null); do logcat_tree "${c}"; done; }

logcat_stream_stop() {
  [ -n "${1:-}" ] || return 0
  local all i=0 p alive
  all="$(logcat_tree "$1")"
  # shellcheck disable=SC2086
  kill ${all} 2> /dev/null || true
  while [ "${i}" -lt 50 ]; do
    alive=0; for p in ${all}; do kill -0 "${p}" 2> /dev/null && alive=1; done
    [ "${alive}" = 1 ] || return 0
    sleep 0.1; i=$((i + 1))
  done
  # shellcheck disable=SC2086
  kill -9 ${all} 2> /dev/null || true
}
