#!/usr/bin/env bash
# Makes sure the pull request's own head commit is in the clone, for the stale-revert guard (ci.yml, job `security`). Usage: bash scripts/ci/fetch-pr-head.sh <head sha>
# The SHA comes from the event (github.event.pull_request.head.sha), so it is the head this run was started for, also on a re-run after a newer push. It does not use
# refs/pull/<n>/head, which GitHub can be late to create (job 158935799686). Fetched by SHA only if it is not there. Anything else fails: the guard is never skipped.
set -euo pipefail

sha="${1:-}"
[[ "${sha}" =~ ^[0-9a-f]{40}$ ]] || { echo "::error title=Stale-revert guard::no pull request head SHA was given"; exit 1; }
if ! git cat-file -e "${sha}^{commit}" 2> /dev/null; then
  git fetch --no-tags origin "${sha}" || echo "could not fetch ${sha} by SHA"
fi
git cat-file -e "${sha}^{commit}" 2> /dev/null || { echo "::error title=Stale-revert guard::the pull request's head ${sha} is not in the clone and cannot be fetched, so the guard cannot run"; exit 1; }
