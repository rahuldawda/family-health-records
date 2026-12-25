#!/usr/bin/env bash
# Self-test of maestro_never_started: it must say "retry" only for the driver-start failure.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/maestro-start-failure.sh"
d="$(mktemp -d)"; trap 'rm -rf "${d}"' EXIT
fails=0
expect() { # $1 label, $2 expected (retry|no-retry), then the function arguments
  local label="$1" want="$2" got="no-retry"; shift 2
  if maestro_never_started "$@"; then got="retry"; fi
  if [ "${got}" = "${want}" ]; then echo "ok   ${label}: ${got}"; else echo "FAIL ${label}: wanted ${want}, got ${got}"; fails=$((fails + 1)); fi
}
printf '<testsuites><testsuite name="s"><testcase id="STORY-091" time="56"><failure>No visible element found: ".*18 or over.*"</failure></testcase></testsuite></testsuites>\n' > "${d}/reason-body.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="2"><failure message="Assertion is false: home-title is visible"/></testcase></testsuite></testsuites>\n' > "${d}/reason-attr.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="2"><failure></failure></testcase></testsuite></testsuites>\n' > "${d}/empty-body.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="2"><failure message=""/></testcase></testsuite></testsuites>\n' > "${d}/empty-attr.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="2"><failure message=""><![CDATA[  ]]></failure></testcase></testsuite></testsuites>\n' > "${d}/empty-cdata.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="2"/></testsuite></testsuites>\n' > "${d}/no-failure.xml"
expect "failure with a reason in the element, 56 s"        no-retry "${d}/reason-body.xml" 56
expect "failure with a reason in the element, 2 s"         no-retry "${d}/reason-body.xml" 2
expect "failure with a reason in the attribute, 2 s"       no-retry "${d}/reason-attr.xml" 2
expect "failure with no message, 2 s (driver never started)" retry  "${d}/empty-body.xml" 2
expect "failure with an empty message attribute, 2 s"      retry    "${d}/empty-attr.xml" 2
expect "failure with only an empty CDATA, 2 s"             retry    "${d}/empty-cdata.xml" 2
# wall clock includes Maestro's start-up: the flow's own time in the XML decides (run 50581779581: 2 s of flow, about 30 s of wall clock)
expect "failure with no message, flow 2 s, wall clock 30 s"  retry    "${d}/empty-body.xml" 30
printf '<testsuites><testsuite name="s"><testcase id="x" time="10"><failure></failure></testcase></testsuite></testsuites>\n' > "${d}/empty-10s.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="56"><failure></failure></testcase></testsuite></testsuites>\n' > "${d}/empty-56s.xml"
expect "failure with a reason, flow 2 s, wall clock 30 s"    no-retry "${d}/reason-body.xml" 30
expect "failure with no message but the flow took 10 s"    no-retry "${d}/empty-10s.xml" 10
expect "failure with no message but the flow took 56 s"    no-retry "${d}/empty-56s.xml" 56
expect "XML missing, 2 s (driver never started)"           retry    "${d}/missing.xml" 2
expect "XML missing, 30 s"                                 no-retry "${d}/missing.xml" 30
expect "XML without any failure element, 2 s (unclear)"    no-retry "${d}/no-failure.xml" 2
expect "unreadable duration (unclear)"                     no-retry "${d}/empty-body.xml" abc
# third rule: the foreground app at failure (CI run 50609486724)
launcher="topResumedActivity=ActivityRecord{66251261 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity t6}"
ours="topResumedActivity=ActivityRecord{1a2b3c u0 dev.fhr.app/.MainActivity t12}"
expect "message in the attribute, 3 s, launcher in front"  retry    "${d}/reason-attr.xml" 3 "${launcher}"
printf '<testsuites><testsuite name="s"><testcase id="x" time="2"><failure>Unable to launch app dev.fhr.app</failure></testcase></testsuite></testsuites>\n' > "${d}/early-body.xml"
expect "message in the text, 2 s, launcher in front"       retry    "${d}/early-body.xml" 2 "${launcher}"
expect "message in the text, 2 s, our app in front"        no-retry "${d}/early-body.xml" 2 "${ours}"
expect "real early assertion failure, our app in front"    no-retry "${d}/reason-attr.xml" 3 "${ours}"
expect "early failure with a message, foreground unknown"  no-retry "${d}/reason-attr.xml" 3 ""
expect "launcher in front but the flow ran 56 s"           no-retry "${d}/reason-body.xml" 56 "${launcher}"
expect "launcher in front, no failure element (unclear)"   no-retry "${d}/no-failure.xml" 2 "${launcher}"
expect "no message, our app in front, 2 s (driver never started)" retry "${d}/empty-body.xml" 2 "${ours}"
# fourth rule: the connection between Maestro and the device was lost (maestro_driver_lost; jobs 157401862000 and 157362276136, 22 Dec 2026)
expect_lost() { # $1 label, $2 expected (retry|no-retry), $3 xml, $4 log
  local got="no-retry"
  if maestro_driver_lost "$3" "$4"; then got="retry"; fi
  if [ "${got}" = "$2" ]; then echo "ok   $1: ${got}"; else echo "FAIL $1: wanted $2, got ${got}"; fails=$((fails + 1)); fi
}
printf 'java.lang.RuntimeException: boom\nCaused by: io.grpc.StatusRuntimeException: UNAVAILABLE\n\tat io.grpc.stub.ClientCalls.x\nCaused by: java.io.IOException: Command failed (tcp:44251): closed\n' > "${d}/lost-tcp.log"
printf 'Caused by: io.grpc.StatusRuntimeException: UNAVAILABLE\nCaused by: java.io.IOException: Command failed (host:transport:emulator-5554): device offline\n' > "${d}/lost-offline.log"
printf 'Caused by: io.grpc.StatusRuntimeException: UNAVAILABLE\n' > "${d}/grpc-only.log"
printf 'Command failed (tcp:44251): closed\n' > "${d}/adb-only.log"
printf 'Element not found: Text matching regex: x\n' > "${d}/assertion.log"
printf '<testsuites><testsuite name="s"><testcase id="x" time="0"><failure>io.grpc.StatusRuntimeException: UNAVAILABLE</failure></testcase></testsuite></testsuites>\n' > "${d}/lost.xml"
printf '<testsuites><testsuite name="s"><testcase id="x" time="30"><failure message="Assertion is false: home-title is visible"/></testcase></testsuite></testsuites>\n' > "${d}/assert.xml"
expect_lost "tcp closed, JUnit says UNAVAILABLE"                       retry    "${d}/lost.xml" "${d}/lost-tcp.log"
expect_lost "device offline, no JUnit file"                            retry    "${d}/missing.xml" "${d}/lost-offline.log"
expect_lost "empty-body JUnit, tcp closed"                             retry    "${d}/empty-body.xml" "${d}/lost-tcp.log"
expect_lost "transport signature but the JUnit holds an assertion"     no-retry "${d}/assert.xml" "${d}/lost-tcp.log"
expect_lost "transport signature but the JUnit says no visible element" no-retry "${d}/reason-body.xml" "${d}/lost-tcp.log"
expect_lost "gRPC UNAVAILABLE without an adb transport cause"          no-retry "${d}/lost.xml" "${d}/grpc-only.log"
expect_lost "adb error without the gRPC status"                        no-retry "${d}/lost.xml" "${d}/adb-only.log"
expect_lost "log of a plain assertion failure"                         no-retry "${d}/lost.xml" "${d}/assertion.log"
expect_lost "no maestro.log"                                           no-retry "${d}/lost.xml" ""
expect_lost "maestro.log path that does not exist"                     no-retry "${d}/lost.xml" "${d}/nope.log"
# fifth rule: Maestro gave up waiting for its on-device driver (maestro_driver_startup_failed; job 160083071779, 25 Dec 2026)
expect_startup() { # $1 label, $2 expected (retry|no-retry), $3 xml, $4 console output, $5 exit code
  local got="no-retry"
  if maestro_driver_startup_failed "$3" "$4" "$5"; then got="retry"; fi
  if [ "${got}" = "$2" ]; then echo "ok   $1: ${got}"; else echo "FAIL $1: wanted $2, got ${got}"; fails=$((fails + 1)); fi
}
printf 'Maestro Android driver did not start up in time on emulator [ emulator-5554 ] (driver port 33271)\n\nThe stack trace was:\nmaestro.MaestroDriverStartupException$AndroidDriverTimeoutException: Maestro Android driver did not start up in time\n\tat maestro.drivers.AndroidDriver.awaitLaunch(AndroidDriver.kt:168)\n' > "${d}/startup.out"
printf 'Maestro Android driver did not start up in time on emulator [ emulator-5554 ]\n' > "${d}/words-only.out"
printf 'maestro.MaestroDriverStartupExceptionHandler: something else\n' > "${d}/longer-name.out"
printf '[Failed] STORY-091 consent (20s) (Element not found)\n' > "${d}/flow-failed.out"
expect_startup "the job's output, no JUnit file"                  retry    "${d}/missing.xml" "${d}/startup.out" 1
expect_startup "exit 124 (the flow's time limit)"                 no-retry "${d}/missing.xml" "${d}/startup.out" 124
expect_startup "killed (exit 137)"                                no-retry "${d}/missing.xml" "${d}/startup.out" 137
expect_startup "exit 0"                                           no-retry "${d}/missing.xml" "${d}/startup.out" 0
expect_startup "unreadable exit code"                             no-retry "${d}/missing.xml" "${d}/startup.out" x
expect_startup "a JUnit file with an assertion"                   no-retry "${d}/assert.xml" "${d}/startup.out" 1
expect_startup "a JUnit file with no message"                     no-retry "${d}/empty-body.xml" "${d}/startup.out" 1
expect_startup "the words without the exception class"            no-retry "${d}/missing.xml" "${d}/words-only.out" 1
expect_startup "another class that starts with the same name"     no-retry "${d}/missing.xml" "${d}/longer-name.out" 1
expect_startup "a plain flow failure without a JUnit file"        no-retry "${d}/missing.xml" "${d}/flow-failed.out" 1
expect_startup "no console output"                                no-retry "${d}/missing.xml" "" 1
[ "${fails}" -eq 0 ] && echo "maestro start-failure decision: all cases pass"
exit "${fails}"
