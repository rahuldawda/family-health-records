#!/usr/bin/env bash
# Failure diagnostics for the Edge Functions server log (docs/CI.md, "Edge runtime failures"). Run in a failed job (`if: failure()`):
#   functions-log-report.sh [log file]      default $FUNCTIONS_LOG_FILE
# Prints the counts of `WorkerAlreadyRetired` and `early termination` lines, the first line of each kind with its neighbours, and the last 80 lines
# (the job ends soon after the failing test, so the end of the log is the failure time). The counts also go to the job summary. When either count is above
# zero it writes ONE `::error title=Edge runtime workers terminated::` annotation, which scripts/ci/flake-ledger.mjs reads as infrastructure
# (class edge-runtime-stall); with no such line it writes none, so a real failure is not called a flake. Always exits 0. Read-only.
set -uo pipefail
log="${1:-${FUNCTIONS_LOG_FILE:-}}"
if [ -z "${log}" ] || [ ! -s "${log}" ]; then echo "functions-log-report: no functions log (${log:-FUNCTIONS_LOG_FILE unset})"; exit 0; fi
retired="$(grep -c 'WorkerAlreadyRetired' "${log}" || true)"
early="$(grep -c -i 'early termination' "${log}" || true)"
total="$(wc -l < "${log}")"
echo "::group::functions server log: ${retired} WorkerAlreadyRetired, ${early} early termination, ${total} lines"
echo "WorkerAlreadyRetired lines: ${retired}"; echo "early termination lines: ${early}"
for pat in 'WorkerAlreadyRetired' 'early termination'; do
  n="$(grep -n -i -m1 "${pat}" "${log}" | cut -d: -f1 || true)"
  if [ -n "${n}" ]; then echo "--- first '${pat}' (line ${n} of ${total}), 3 lines either side"; sed -n "$((n > 3 ? n - 3 : 1)),$((n + 3))p" "${log}" | cut -c1-300; fi
done
echo "--- last 80 lines"; tail -n 80 "${log}" | cut -c1-300
echo "::endgroup::"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf '### Edge Functions server log\n\n`WorkerAlreadyRetired`: %s lines, `early termination`: %s lines (of %s).\n\n' "${retired}" "${early}" "${total}" >> "${GITHUB_STEP_SUMMARY}"
fi
if [ "${retired}" -gt 0 ] || [ "${early}" -gt 0 ]; then
  echo "::error title=Edge runtime workers terminated::WorkerAlreadyRetired=${retired} early-termination=${early} in the functions server log (a worker was retired or ran out of wall-clock time. With the per_worker policy that happened to every worker on every job, so counts of 30 to 50 meant nothing; since 22 Dec 2026 the policy is oneshot and a line here means one request really did run out of time or the runner stalled: look at the first line and its neighbours before calling it infrastructure)"
fi
exit 0
