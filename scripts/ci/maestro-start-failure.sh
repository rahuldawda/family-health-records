#!/usr/bin/env bash
# Decision helpers for run-maestro.sh (sourced, defines functions). Self-test: scripts/ci/test-maestro-start-failure.sh.
#
# maestro_never_started <junit-xml> <seconds>: exit 0 ("Maestro never started, retry once") only when BOTH hold:
#   1. the flow ran for less than 10 s (the time in the JUnit file when it has one, else the seconds passed in), and
#   2. the JUnit file is missing, or it holds a <failure> element with no message (neither a non-empty message="..." attribute nor
#      any text inside the element).
# Third rule (CI run 50609486724: STORY-095 "Failed (3s)" with the launcher in front, so the app never launched, yet the failure had a message):
# maestro_never_started <junit-xml> <seconds> <foreground>: <foreground> is the resumed-activity line at the time of the failure. When the flow ran for
# less than 10 s, the JUnit file holds a <failure> element (any message), and <foreground> is not empty and does not name dev.fhr.app, it is also
# a start failure: exit 0. An empty <foreground> (not known) never triggers this rule. A failure with our app in front stays a real failure.
# Anything else exits 1 ("do not retry"): a failure with a reason (an assertion that did not hold), a failure that took 10 s or more,
# a file with no <failure> element at all, an unreadable duration. If it is unclear, there is no retry.
# (Maestro 2.14.0 does not leave a maestro.log for real failures either, so the log is not a usable signal: N1 negative proof, job 156032157177.)
maestro_never_started() {
  local xml="$1" secs="$2" fg="${3:-}"
  case "${secs}" in '' | *[!0-9]*) return 1 ;; esac
  [ ! -e "${xml}" ] && { [ "${secs}" -lt 10 ] && return 0; return 1; }
  [ -r "${xml}" ] || return 1
  local flat tag body t
  flat="$(tr '\r\n' '  ' < "${xml}")"
  # The wall-clock seconds passed in include Maestro's own start-up (JVM, driver install: run 50581779581 took about 30 s for a flow that
  # Maestro reported as "(2s)"). When the JUnit file reports the flow's own time, that is the duration that counts.
  t="$(grep -oE '<testcase[^>]* time="[0-9]+' <<< "${flat}" | head -n 1 | grep -oE '[0-9]+$' || true)"
  if [ -n "${t}" ]; then secs="${t}"; fi
  [ "${secs}" -lt 10 ] || return 1
  tag="$(grep -oE '<failure[^>]*>' <<< "${flat}" | head -n 1 || true)"
  [ -n "${tag}" ] || return 1 # no <failure> element: unclear
  # A reason is given: a real failure, unless our app was not even in front (the launcher, an error dialog, another app).
  local has_reason=0
  if grep -qE 'message="[^"]+"' <<< "${tag}"; then has_reason=1; fi
  if [ "${has_reason}" = 1 ]; then
    if [ -n "${fg}" ] && ! grep -q 'dev\.fhr\.app' <<< "${fg}"; then return 0; fi
    return 1
  fi
  case "${tag}" in *'/>') return 0 ;; esac # <failure .../> with no message
  body="$(sed -E 's/^.*<failure[^>]*>//; s/<\/failure>.*$//' <<< "${flat}" | sed -E 's/<!\[CDATA\[//g; s/\]\]>//g' | tr -d '[:space:]')"
  if [ -z "${body}" ]; then return 0; fi # no text inside: no reason
  [ -n "${fg}" ] && ! grep -q 'dev\.fhr\.app' <<< "${fg}" # a reason in the text, but our app was not in front
}

# maestro_driver_lost <junit-xml> <maestro-log>: exit 0 ("the connection between Maestro and the device was lost, retry once") only when ALL hold:
#   1. <maestro-log> (this attempt's maestro.log; a missing or unreadable file is "no") holds the Maestro-to-driver transport failure: the gRPC status
#      `io.grpc.StatusRuntimeException: UNAVAILABLE` AND an adb transport error as its cause, `Command failed (tcp:<port>): closed` (job 157401862000, flow
#      STORY-058, 243 ms) or `Command failed (host:transport:<serial>): device offline` (job 157362276136, STORY-095). Both come from dadb/adb, below
#      anything a flow asserts;
#   2. the JUnit failure text, if there is any, does not read like a flow assertion (`Assertion is false`, `Element not found`, `No visible element`,
#      `Text matching`, `not visible`, `Unable to launch`): a flow that failed on its own terms is never retried. No JUnit file is fine (the transport died
#      before a report was written).
# Unclear means no retry. run_flow retries at most once per flow and at most MAESTRO_DRIVER_LOST_MAX (default 3) times per job, counts each in
# start-retries.txt and in the "Maestro driver connection lost" annotation (read by scripts/ci/flake-ledger.mjs), so it is never silent.
# Self-test: scripts/ci/test-maestro-start-failure.sh.
maestro_driver_lost() {
  local xml="$1" log="${2:-}"
  [ -n "${log}" ] && [ -r "${log}" ] || return 1
  grep -qE 'io\.grpc\.StatusRuntimeException: UNAVAILABLE' "${log}" || return 1
  grep -qE 'Command failed \((tcp:[0-9]+|host:transport:[^)]*)\): (closed|device offline)' "${log}" || return 1
  if [ -r "${xml}" ] && tr '\r\n' '  ' < "${xml}" | grep -qE 'Assertion is false|Element not found|No visible element|Text matching|not visible|Unable to launch'; then return 1; fi
  return 0
}

# maestro_driver_startup_failed <junit-xml> <console-output> <exit-code>: exit 0 ("Maestro's on-device driver did not start up, retry once") only when ALL hold:
#   1. the exit code is a failure of Maestro's own: not 0, and below 124 (124 is the flow's time limit, above it a kill or a signal);
#   2. there is no JUnit file for this attempt: no flow result was written;
#   3. this attempt's console output names the class maestro.MaestroDriverStartupException (job 160083071779, STORY-091-consent:
#      `...$AndroidDriverTimeoutException: Maestro Android driver did not start up in time`; it is printed on the console, the saved maestro.log ends at
#      "Selected device"). maestro_never_started cannot see it: Maestro 2.14.0 waits 15 s for the driver (AndroidDriver.kt, SERVER_LAUNCH_TIMEOUT_MS), over its 10 s.
# Unclear means no retry. run_flow counts it in the same per-job budget as a lost connection. Self-test: scripts/ci/test-maestro-start-failure.sh.
maestro_driver_startup_failed() {
  local xml="$1" out="${2:-}" rc="${3:-}"
  case "${rc}" in '' | *[!0-9]*) return 1 ;; esac
  [ "${rc}" -gt 0 ] && [ "${rc}" -lt 124 ] || return 1
  [ ! -e "${xml}" ] || return 1
  [ -n "${out}" ] && [ -r "${out}" ] || return 1
  grep -qE 'maestro\.MaestroDriverStartupException([$:[:space:]]|$)' "${out}"
}
