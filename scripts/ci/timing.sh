#!/usr/bin/env bash
# Step timing for the CI job summary (docs/CI.md). Usage:
#   bash scripts/ci/timing.sh mark "<label>"   record that <label> just finished
#   bash scripts/ci/timing.sh summary          append a table to the job summary
# Each row is the time since the previous mark. The first mark is the job start.
set -euo pipefail
file="${RUNNER_TEMP:-/tmp}/fhr-timing.tsv"
case "${1:-}" in
  mark)
    printf '%s\t%s\n' "$(date +%s)" "${2:?label required}" >> "$file"
    ;;
  summary)
    [ -f "$file" ] || exit 0
    out="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
    {
      echo "### Timings: ${GITHUB_JOB:-job}"
      echo
      echo "| Step | Seconds |"
      echo "| --- | ---: |"
      awk -F '\t' 'NR == 1 { first = $1; prev = $1; next } { printf "| %s | %d |\n", $2, $1 - prev; prev = $1 } END { printf "| **total** | **%d** |\n", prev - first }' "$file"
    } >> "$out"
    ;;
  *)
    echo "usage: timing.sh mark <label> | summary" >&2
    exit 2
    ;;
esac
