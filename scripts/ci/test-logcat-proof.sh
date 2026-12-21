#!/usr/bin/env bash
# Self-test of logcat-proof.sh: a leak in the app's process is found, the system's own line about the deep link is not a leak, other processes are ignored,
# and no pid is an error (never a pass).
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/logcat-proof.sh"
d="$(mktemp -d)"; trap 'rm -rf "${d}"' EXIT
fails=0
expect() { # label, wanted exit code, then the function arguments
  local label="$1" want="$2" got=0; shift 2
  logcat_leaks "$@" > "${d}/out" 2>&1 || got=$?
  if [ "${got}" = "${want}" ]; then echo "ok   ${label}: exit ${got}"; else echo "FAIL ${label}: wanted ${want}, got ${got}"; fails=$((fails + 1)); fi
}
sys='12-21 04:00:01.000   646   685 I ActivityTaskManager: START u0 {act=android.intent.action.VIEW dat=fhr-e2e://crash?message=Hemoglobin%2013.2%20g%2FdL&code=Total%20Cholesterol%20182 pkg=dev.fhr.app}
12-21 04:00:01.100   646   685 I ActivityManager: Start proc 11422:dev.fhr.app/u0a255 for next-top-activity'
clean='12-21 04:00:02.000 11422 11440 I ReactNativeJS: {"event":"render_error","code":"render_error"}
12-21 04:00:02.100 11422 11440 E ReactNativeJS: boundary caught an error build 13.2.1 size 182 ms'
printf '%s\n%s\n' "${sys}" "${clean}" > "${d}/clean.txt"
printf '%s\n%s\n12-21 04:00:03.000 11422 11440 E ReactNativeJS: Error: Hemoglobin 13.2 g/dL\n' "${sys}" "${clean}" > "${d}/leak-word.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 E AndroidRuntime: Total Cholesterol 182\n' "${sys}" > "${d}/leak-chol.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 W ReactNative: value 13.2 g/dL\n' "${sys}" > "${d}/leak-unit.txt"
printf '%s\n12-21 04:00:03.000 20000 20001 E Other: Hemoglobin 13.2 g/dL\n' "${sys}" > "${d}/other-proc.txt"
key64=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
printf '%s\n12-21 04:00:03.000 11422 11440 E SQLiteLog: (1) near "PRAGMA key = x%s": syntax error\n' "${sys}" "'${key64}'" > "${d}/leak-pragma.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 E SQLiteLog: failed to open with %s\n' "${sys}" "${key64}" > "${d}/leak-hex.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 W SQLiteLog: the pragma key word alone, lower case\n' "${sys}" > "${d}/leak-pragma-lower.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 I App: sha %s and a short run 0123456789abcdef0123456789abcdef\n' "${sys}" "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde" > "${d}/short-hex.txt"
printf '%s\n12-21 04:00:03.000 20000 20001 E Other: PRAGMA key and %s\n' "${sys}" "${key64}" > "${d}/other-proc-key.txt"
pids="$(logcat_app_pids "${d}/clean.txt" "")"
[ "${pids}" = "11422" ] && echo "ok   pid from Start proc: ${pids}" || { echo "FAIL pid from Start proc: '${pids}'"; fails=$((fails + 1)); }
expect "clean log (system deep-link line, a build number and a size are not leaks)" 0 "${d}/clean.txt" 11422
expect "leak: the words in the app's process"   1 "${d}/leak-word.txt" 11422
expect "leak: Total Cholesterol 182"            1 "${d}/leak-chol.txt" 11422
expect "leak: a value with its unit"            1 "${d}/leak-unit.txt" 11422
expect "the same text in another process is not the app's" 0 "${d}/other-proc.txt" 11422
expect "leak: PRAGMA key in the app's process"   1 "${d}/leak-pragma.txt" 11422
expect "leak: a 64-hex run (the key)"            1 "${d}/leak-hex.txt" 11422
expect "leak: pragma key in lower case"          1 "${d}/leak-pragma-lower.txt" 11422
expect "63 hex characters and a 32-hex run are not a key" 0 "${d}/short-hex.txt" 11422
expect "PRAGMA key and a 64-hex run in another process are not the app's" 0 "${d}/other-proc-key.txt" 11422
logcat_leaks "${d}/leak-hex.txt" 11422 > "${d}/shape.txt" 2>&1 || true
if grep -q '0123456789abcdef' "${d}/shape.txt" || ! grep -q '<HEX>' "${d}/shape.txt"; then echo "FAIL the shape of a hex leak shows the key or lacks <HEX>"; fails=$((fails + 1)); else echo "ok   the shape of a hex leak is masked (<HEX>)"; fi
expect "no pid is an error, not a pass"         2 "${d}/clean.txt"
grep -q 'Hemoglobin' "${d}/out" && { echo "FAIL a line of the log was printed"; fails=$((fails + 1)); } || echo "ok   no log text is printed"
[ "${fails}" = 0 ] || { echo "${fails} failure(s)"; exit 1; }
echo "all ok"
