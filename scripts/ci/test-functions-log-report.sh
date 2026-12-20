#!/usr/bin/env bash
# Self-test of functions-log-report.sh: counts, the annotation only when there is evidence, no failure exit.
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; tmp="$(mktemp -d)"; trap 'rm -rf "${tmp}"' EXIT; fail=0
{ for i in $(seq 1 100); do echo "line ${i} ok"; done; echo "ERROR WorkerAlreadyRetired: get-about-you"; echo "worker early termination: wall clock"; echo "worker early termination: wall clock"; } > "${tmp}/bad.log"
for i in $(seq 1 100); do echo "line ${i} ok"; done > "${tmp}/clean.log"
out="$(GITHUB_STEP_SUMMARY="${tmp}/sum" bash "${here}/functions-log-report.sh" "${tmp}/bad.log")"; rc=$?
[ "${rc}" = 0 ] && echo "ok   exits 0" || { echo "FAIL exit ${rc}"; fail=1; }
grep -q '^WorkerAlreadyRetired lines: 1$' <<< "${out}" && grep -q '^early termination lines: 2$' <<< "${out}" && echo "ok   counts" || { echo "FAIL counts"; fail=1; }
grep -q '^::error title=Edge runtime workers terminated::WorkerAlreadyRetired=1 early-termination=2' <<< "${out}" && echo "ok   annotation with evidence" || { echo "FAIL annotation"; fail=1; }
[ "$(grep -c 'last 80 lines' <<< "${out}")" = 1 ] && [ "$(grep -c '^line 1[0-9] ok' <<< "${out}")" = 0 ] && echo "ok   only the last 80 lines" || { echo "FAIL tail"; fail=1; }
grep -q 'WorkerAlreadyRetired' "${tmp}/sum" && echo "ok   job summary" || { echo "FAIL summary"; fail=1; }
out="$(bash "${here}/functions-log-report.sh" "${tmp}/clean.log")"
grep -q '^::error' <<< "${out}" && { echo "FAIL annotation without evidence"; fail=1; } || echo "ok   no annotation without evidence"
out="$(bash "${here}/functions-log-report.sh" "${tmp}/missing.log")"; [ "$?" = 0 ] && echo "ok   missing log is fine" || fail=1
exit "${fail}"
