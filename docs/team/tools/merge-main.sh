#!/usr/bin/env bash
# merge-main.sh <worktree>: merge origin/main into the branch checked out there. A conflict in a protected-tests list is
# resolved as the union of both sides; any other conflict stops the script (exit 2). Then the hygiene check, and the
# type check when dependencies are installed. Never rebases, never pushes.
set -uo pipefail
T="$(cd "$(dirname "$0")" && pwd)"
cd "$1" || exit 1
git status --short | grep -v '^??' && { echo "dirty: $1"; exit 1; }
git fetch -q origin main
if git merge --no-edit origin/main > /dev/null 2>&1; then echo "clean merge"; else
  for f in $(git diff --name-only --diff-filter=U | grep -E '^\.claude/protected-tests(\.txt|\.d/[^/]+\.txt)$' || true); do
    python3 "$T/union-protected.py" "$f" && git add "$f"
  done
  left="$(git diff --name-only --diff-filter=U)"
  if [ -n "$left" ]; then echo "unresolved conflicts:"; echo "$left"; exit 2; fi
  git commit -q --no-edit && echo "merged with protected-list union"
fi
node scripts/ci/check-repo-hygiene.mjs
if [ -d node_modules ]; then
  log="$(mktemp)"
  TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 pnpm typecheck > "$log" 2>&1 \
    && echo "typecheck ok" || { echo "TYPECHECK FAILED after merge ($log); fix before pushing"; grep -m5 "error TS" "$log"; exit 3; }
fi
git log --oneline -1
