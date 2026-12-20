#!/usr/bin/env bash
# Decision helper for run-maestro.sh (sourced, defines one function). Self-test: scripts/ci/test-maestro-start-failure.sh.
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
