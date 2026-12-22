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
  echo "::error title=Edge runtime workers terminated::WorkerAlreadyRetired=${retired} early-termination=${early} in the functions server log (with the per_worker policy every worker is retired some minutes after it boots, so early-termination counts of 30 to 50 are routine and say nothing; WorkerAlreadyRetired is the real signal: a request met a worker at the moment it retired. A rare race, no config key avoids it: see docs/CI.md, Edge runtime workers)"
fi
exit 0
