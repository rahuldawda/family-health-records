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
printf '%s\n%s\n12-21 04:00:03.000 20000 20001 E Other: Hemoglobin 13.2 g/dL\n' "${sys}" "${clean}" > "${d}/other-proc.txt"
key64=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
printf '%s\n12-21 04:00:03.000 11422 11440 E SQLiteLog: (1) near "PRAGMA key = x%s": syntax error\n' "${sys}" "'${key64}'" > "${d}/leak-pragma.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 E SQLiteLog: failed to open with %s\n' "${sys}" "${key64}" > "${d}/leak-hex.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 W SQLiteLog: the pragma key word alone, lower case\n' "${sys}" > "${d}/leak-pragma-lower.txt"
printf '%s\n12-21 04:00:03.000 11422 11440 I App: sha %s and a short run 0123456789abcdef0123456789abcdef\n' "${sys}" "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde" > "${d}/short-hex.txt"
printf '%s\n%s\n12-21 04:00:03.000 20000 20001 E Other: PRAGMA key and %s\n' "${sys}" "${clean}" "${key64}" > "${d}/other-proc-key.txt"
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
# nothing to look at is not a pass
: > "${d}/nothing.txt"
printf '%s\n' "${sys}" > "${d}/no-app-line.txt"
expect "an empty log is not a pass"                2 "${d}/nothing.txt" 11422
expect "a log with no line of the app is not a pass" 2 "${d}/no-app-line.txt" 11422
says_() { # label, wanted exit code, command
  local label="$1" want="$2" got=0; shift 2
  "$@" > "${d}/out" 2>&1 || got=$?
  if [ "${got}" = "${want}" ]; then echo "ok   ${label}: exit ${got}"; else echo "FAIL ${label}: wanted ${want}, got ${got}"; fails=$((fails + 1)); fi
}
# logcat_app_holds (R4: the canary, the fixtures' names)
printf '%s\n%s\n12-21 04:00:03.000 11422 11440 I App: opened fhr-fixture-scan.pdf\n' "${sys}" "${clean}" > "${d}/name-app.txt"
printf '%s\n%s\n12-21 04:00:03.000 20000 20001 I Picker: opened fhr-fixture-scan.pdf\n' "${sys}" "${clean}" > "${d}/name-other.txt"
says_ "names: the app's line holds one"            1 logcat_app_holds "${d}/name-app.txt" "" fhr-fixture-report fhr-fixture-scan
says_ "names: another process may hold it"         0 logcat_app_holds "${d}/name-other.txt" "" fhr-fixture-scan
says_ "names: a live pid with no Start proc line"  1 logcat_app_holds "${d}/name-app.txt" 11422 fhr-fixture-scan
says_ "names: an empty log is not a pass"          2 logcat_app_holds "${d}/nothing.txt" 11422 x
says_ "names: no line of the app is not a pass"    2 logcat_app_holds "${d}/no-app-line.txt" 11422 x
says_ "names: no string is not a pass"             2 logcat_app_holds "${d}/clean.txt" 11422
says_ "names: an empty string is not a pass"       2 logcat_app_holds "${d}/clean.txt" 11422 ""
# logcat_hashes (STORY-009): a list that is empty or malformed is not a pass, and a hash is never printed
h1="$(printf 'a%.0s' $(seq 64))"; h2="$(printf 'b%.0s' $(seq 64))"
echo "${h1}" > "${d}/list1"; echo "${h2}" > "${d}/list2"; : > "${d}/list-empty"; printf '\n' > "${d}/list-blank"
echo 'ERROR: relation does not exist' > "${d}/list-text"; echo "${h1%a}" > "${d}/list-short"; printf '%s\n\n' "${h1}" > "${d}/list-gap"
printf '%s\n12-21 04:00:03.000 1 1 I X: %s\n' "${clean}" "${h2}" > "${d}/hash-log.txt"
says_ "hashes: none of them in the log"            0 logcat_hashes "${d}/clean.txt" "${d}/list1" "${d}/list2"
says_ "hashes: one of the second list is"          1 logcat_hashes "${d}/hash-log.txt" "${d}/list1" "${d}/list2"
grep -q "${h2}" "${d}/out" && { echo "FAIL a hash was printed"; fails=$((fails + 1)); } || echo "ok   no hash is printed"
for l in empty blank text short gap; do says_ "hashes: a ${l} list is not a pass" 2 logcat_hashes "${d}/clean.txt" "${d}/list1" "${d}/list-${l}"; grep -q '^::error ' "${d}/out" || { echo "FAIL no ::error line for a ${l} list"; fails=$((fails + 1)); }; done
says_ "hashes: a missing list is not a pass"       2 logcat_hashes "${d}/clean.txt" "${d}/list-none"
says_ "hashes: no list is not a pass"              2 logcat_hashes "${d}/clean.txt"
says_ "hashes: an empty log is not a pass"         2 logcat_hashes "${d}/nothing.txt" "${d}/list1"
# logcat_marked (STORY-108): the whole log, only the test driver's own process is excused
marked() { # label, wanted exit code, log file, ps file
  local label="$1" want="$2" got=0
  logcat_marked "$3" s108-mark s108-end "$4" 'Total Cholesterol' CHOL_TOTAL 'Test Patient A' > "${d}/out" 2>&1 || got=$?
  if [ "${got}" = "${want}" ]; then echo "ok   ${label}: exit ${got}"; else echo "FAIL ${label}: wanted ${want}, got ${got}"; fails=$((fails + 1)); fi
}
head_='12-21 05:00:00.000  5000  5000 I FhrCheck: s108-mark
12-21 05:00:00.100   646   685 I ActivityManager: Start proc 11422:dev.fhr.app/u0a255 for next-top-activity'
drv='12-21 05:00:00.200   646   685 I ActivityManager: Start proc 777:dev.mobile.maestro/u0a300 for added application'
drvline='12-21 05:00:01.000   777   790 I Maestro : Skipping invisible child: text: Total Cholesterol; id: trends-row-CHOL_TOTAL'
printf '  PID   UID NAME\n    1     0 init\n' > "${d}/nops" # sampled, and no process of interest
tail_='12-21 05:00:09.000  5001  5001 I FhrCheck: s108-end'
mk() { local f="${d}/$1"; shift; printf '%s\n' "$@" "${tail_}" > "${f}"; }
mk m-driver "${head_}" "${drv}" "${drvline}"
mk m-app "${head_}" "${drv}" "${drvline}" '12-21 05:00:02.000 11422 11440 I ReactNativeJS: Test Patient A'
mk m-system "${head_}" "${drv}" '12-21 05:00:02.000   646   685 I ActivityTaskManager: Total Cholesterol'
mk m-unknown "${head_}" "${drv}" '12-21 05:00:02.000   999   999 I Maestro : Skipping invisible child: Total Cholesterol'
mk m-reused "${head_}" "${drv}" "${drvline}" '12-21 05:00:03.000   646   685 I ActivityManager: Start proc 777:com.android.other/u0a301 for service'
mk m-early "${head_}" "${drvline}" "${drv}"
mk m-forged "${head_}" '12-21 05:00:00.200 11422 11440 I ReactNativeJS: Start proc 888:dev.mobile.maestro/u0a300 x' '12-21 05:00:01.000   888   888 I X: Total Cholesterol'
mk m-like "${head_}" '12-21 05:00:00.200   646   685 I ActivityManager: Start proc 777:dev.mobile.maestro.other/u0a300 x' "${drvline}"
mk m-noapp '12-21 05:00:00.000  5000  5000 I FhrCheck: s108-mark' "${drv}" "${drvline}"
mk m-rotated "${drv}" '12-21 05:00:00.100   646   685 I ActivityManager: Start proc 11422:dev.fhr.app/u0a255 x'
printf '  PID   UID NAME\n  777 10300 dev.mobile.maestro\n' > "${d}/ps-driver"
mk m-live "${head_}" "${drvline}"
: > "${d}/m-empty"
# samples appended while the test ran (job 159136939078: no Start proc line, and the driver gone from the last look)
ps_() { local f="${d}/$1"; shift; printf '  PID   UID NAME\n' > "${f}"; printf '%s\n' "$@" >> "${f}"; }
ps_ ps-sampled '  777 10300 dev.mobile.maestro' '  PID   UID NAME' '  777 10300 dev.mobile.maestro' '  PID   UID NAME' '    1     0 init'
ps_ ps-two '  777 10300 dev.mobile.maestro' '  777 10301 com.android.other'
ps_ ps-forked '  777 0 zygote64' '  777 10300 dev.mobile.maestro'
ps_ ps-only-forked '  777 0 zygote64'
ps_ ps-forked-app '  777 0 zygote64' '  777 10255 dev.fhr.app'
ps_ ps-short '  777 10300 dev.mobile.maestro' '  777 10300 .mobile.maestro'
ps_ ps-only-short '  777 10300 .mobile.maestro'
ps_ ps-bracket '  777 10300 dev.mobile.maestro' '  777 10300 [.mobile.maestro]'
ps_ ps-only-bracket '  777 10300 [.mobile.maestro]'
ps_ ps-bracket-app '  777 10255 [.mobile.maestro]' '  777 10255 dev.fhr.app'
ps_ ps-bracket-other '  777 10300 [.mobile.maestro]' '  777 10300 dev.mobile.maestro' '  777 10301 com.android.other'
ps_ ps-bracket-like '  777 10300 dev.mobile.maestro' '  777 10300 [mobile.maestro.x]'
ps_ ps-short-app '  777 10255 .mobile.maestro' '  777 10255 dev.fhr.app'
ps_ ps-short-other '  777 10300 .mobile.maestro' '  777 10300 dev.mobile.maestro' '  777 10301 com.android.other'
ps_ ps-was-app '  777 10255 dev.fhr.app' '  777 10300 dev.mobile.maestro'
ps_ ps-both-drivers '  777 10300 dev.mobile.maestro' '  777 10300 dev.mobile.maestro.test'
ps_ ps-app-pid '  777 10300 dev.mobile.maestro' '11422 10255 dev.fhr.app'
: > "${d}/ps-empty"
ps_ ps-other '  777 10301 com.android.other'
printf '  PID   UID NAME\n' > "${d}/ps-header"
mk m-apptag "${head_}" '12-21 05:00:02.000 11422 11440 I Maestro : Skipping invisible child: Total Cholesterol'
marked "only the driver wrote report text"               0 "${d}/m-driver" "${d}/nops"
grep -q '^NOTE: 1 lines by the test driver.*none by any other process.*<HIT>' "${d}/out" && ! grep -q 'Total Cholesterol' "${d}/out" && echo "ok   the excused line is counted and masked" || { echo "FAIL the excused note"; fails=$((fails + 1)); }
marked "a live driver process is excused"                0 "${d}/m-live" "${d}/ps-driver"
marked "leak: the app's process"                         1 "${d}/m-app" "${d}/nops"
grep -q 'hit \[Test Patient A\].*pid=11422 process=dev.fhr.app/u0a255 tag=ReactNativeJS' "${d}/out" && echo "ok   the hit names marker, pid, process and tag" || { echo "FAIL the diagnostic of a hit"; fails=$((fails + 1)); }
marked "leak: system_server"                             1 "${d}/m-system" "${d}/nops"
marked "leak: an unknown pid with the driver's tag and words" 1 "${d}/m-unknown" "${d}/nops"
marked "leak: the pid was also another package's"        1 "${d}/m-reused" "${d}/nops"
marked "leak: a line before the driver started"          1 "${d}/m-early" "${d}/nops"
marked "leak: a Start proc line the system did not write" 1 "${d}/m-forged" "${d}/nops"
marked "leak: a package that only begins like the driver" 1 "${d}/m-like" "${d}/nops"
printf '  PID   UID NAME\n  777 10255 dev.fhr.app\n' > "${d}/ps-app"
marked "leak: the pid the driver had is now the app's"   1 "${d}/m-driver" "${d}/ps-app"
marked "leak: our old process, then the driver on the same pid, still alive" 1 "${d}/m-early" "${d}/ps-driver"
mk m-nopid "${head_}" "${drv}" '--------- Total Cholesterol'
marked "leak: a marker line with no pid"                  1 "${d}/m-nopid" "${d}/nops"
printf '%s\n' "${head_}" "${drv}" "${drvline}" > "${d}/m-cut"
marked "a log cut off before the end mark is not a pass"  2 "${d}/m-cut" "${d}/nops"
marked "no process of the app is not a pass"             2 "${d}/m-noapp" "${d}/nops"
marked "a rotated log (start mark gone) is not a pass"   2 "${d}/m-rotated" "${d}/nops"
marked "an empty log is not a pass"                      2 "${d}/m-empty" "${d}/nops"
marked "a driver that only the samples saw is excused"     0 "${d}/m-live" "${d}/ps-sampled"
marked "leak: the app's pid writing with the tag Maestro"  1 "${d}/m-apptag" "${d}/ps-app-pid"
marked "leak: a pid sampled under two names"              1 "${d}/m-live" "${d}/ps-two"
marked "a driver sampled once before it had its name"      0 "${d}/m-live" "${d}/ps-forked"
marked "leak: a pid that never got a name"                1 "${d}/m-live" "${d}/ps-only-forked"
marked "leak: the app, sampled once before it had its name" 1 "${d}/m-live" "${d}/ps-forked-app"
marked "a driver sampled once by its short kernel name"    0 "${d}/m-live" "${d}/ps-short"
marked "leak: a pid known only by the short kernel name"  1 "${d}/m-live" "${d}/ps-only-short"
marked "leak: the app, sampled once by that short name"   1 "${d}/m-live" "${d}/ps-short-app"
marked "leak: the driver, its short name and a third one" 1 "${d}/m-live" "${d}/ps-short-other"
marked "a driver sampled once by its short name in brackets" 0 "${d}/m-live" "${d}/ps-bracket"
marked "a driver the log started, sampled in brackets"     0 "${d}/m-driver" "${d}/ps-bracket"
marked "leak: a pid known only by the name in brackets"   1 "${d}/m-live" "${d}/ps-only-bracket"
marked "leak: the app, sampled once by the name in brackets" 1 "${d}/m-live" "${d}/ps-bracket-app"
marked "leak: the driver, its name in brackets and a third one" 1 "${d}/m-live" "${d}/ps-bracket-other"
marked "leak: the driver and another name in brackets"    1 "${d}/m-live" "${d}/ps-bracket-like"
marked "leak: a pid sampled as the app, then the driver"  1 "${d}/m-live" "${d}/ps-was-app"
marked "leak: two names, though the log started the driver" 1 "${d}/m-driver" "${d}/ps-two"
marked "leak: both driver names on one pid"               1 "${d}/m-live" "${d}/ps-both-drivers"
marked "leak: the log started the driver, ps names another" 1 "${d}/m-driver" "${d}/ps-other"
marked "empty samples: an unproven writer fails"          1 "${d}/m-live" "${d}/ps-empty"
grep -q 'holds 1 Start proc line(s), for: dev.fhr.app; start mark present; ps samples are empty' "${d}/out" && echo "ok   an unknown writer says what the log held" || { echo "FAIL the diagnostic of an unknown writer"; fails=$((fails + 1)); }
marked "empty samples are not a pass"                     2 "${d}/m-driver" "${d}/ps-empty"
marked "a header alone is not a sample"                   2 "${d}/m-driver" "${d}/ps-header"
got=0; logcat_marked "${d}/m-app" s108-mark s108-end "${d}/nops" "" > "${d}/out" 2>&1 || got=$?
[ "${got}" = 2 ] && echo "ok   markers that are all empty are not a pass: exit 2" || { echo "FAIL empty markers: wanted 2, got ${got}"; fails=$((fails + 1)); }
# logcat_stream_*: a stand-in adb whose `logcat` runs `tail` as a grandchild (as the bounded shim does with timeout and adb) and whose `log` appends to the "device" log
mkdir "${d}/bin"
cat > "${d}/bin/adb" << 'SHIM'
#!/bin/sh
case "$1 $2" in
  "logcat -v") timeout 30 tail -n +1 -f "$FAKE_LOG"; exit $? ;;
  "shell log") [ -n "${FAKE_DEAF:-}" ] || echo "12-21 05:00:00.000  5000  5000 I FhrCheck: $5" >> "$FAKE_LOG" ;;
esac
SHIM
chmod +x "${d}/bin/adb"
export FAKE_LOG="${d}/device.log"; : > "${FAKE_LOG}"
PATH="${d}/bin:${PATH}"
says() { # label, wanted exit code, command
  local label="$1" want="$2" got=0; shift 2
  "$@" > "${d}/out" 2>&1 || got=$?
  if [ "${got}" = "${want}" ]; then echo "ok   ${label}: exit ${got}"; else echo "FAIL ${label}: wanted ${want}, got ${got}"; fails=$((fails + 1)); fi
}
spid="$(logcat_stream_start "${d}/stream")"
says "stream: the start mark arrives" 0 logcat_stream_mark "${d}/stream" m-start 10
echo 'a line between two looks' >> "${FAKE_LOG}"
says "stream: the end mark arrives" 0 logcat_stream_mark "${d}/stream" m-end 10
says "stream: a line written before the end mark is in the file" 0 grep -qF 'a line between two looks' "${d}/stream"
says "stream: a running stream without a notice is fine" 0 logcat_stream_check "${d}/stream" "${spid}"
FAKE_DEAF=1 says "stream: a mark that never arrives is not a pass" 2 logcat_stream_mark "${d}/stream" m-lost 2
cp "${d}/stream" "${d}/dropped"; echo '12-21 05:00:01.000   100   100 I liblog  : 12 messages dropped' >> "${d}/dropped"; : > "${d}/dropped.err"
says "stream: a dropped-lines notice is not a pass" 2 logcat_stream_check "${d}/dropped" "${spid}"
cp "${d}/stream" "${d}/quoted"; echo '12-21 05:00:01.000   777   790 I Maestro : text: read: unexpected EOF' >> "${d}/quoted"; : > "${d}/quoted.err"
says "stream: screen text that quotes the notice is not one" 0 logcat_stream_check "${d}/quoted" "${spid}"
cp "${d}/stream" "${d}/eof"; echo 'read: unexpected EOF!' > "${d}/eof.err"
says "stream: unexpected EOF on stderr is not a pass" 2 logcat_stream_check "${d}/eof" "${spid}"
tree="$(logcat_tree "${spid}")"
logcat_stream_stop "${spid}"
left=0; for p in ${tree}; do kill -0 "${p}" 2> /dev/null && left=$((left + 1)); done
if [ "$(printf '%s\n' ${tree} | wc -l)" -ge 3 ] && [ "${left}" = 0 ]; then echo "ok   stream: stop ends the whole process tree"; else echo "FAIL stream: stop left ${left} process(es) of: ${tree}"; fails=$((fails + 1)); fi
says "stream: a stream that died is not a pass" 2 logcat_stream_check "${d}/stream" "${spid}"
says "stream: stop with no pid is no error" 0 logcat_stream_stop ""
[ "${fails}" = 0 ] || { echo "${fails} failure(s)"; exit 1; }
echo "all ok"
