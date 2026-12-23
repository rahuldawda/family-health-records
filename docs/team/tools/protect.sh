#!/usr/bin/env bash
# Team lead only. protect.sh <worktree> <header> <file>...: add approved acceptance tests to the protected set and commit.
# One list file per story: .claude/protected-tests.d/<header-slug>.txt (.claude/protected-tests.txt is frozen, so branches
# no longer conflict on it). A path already in any list is skipped. Env: FHR_TRAILERS (optional commit trailers).
set -euo pipefail
W="$1"; H="$2"; shift 2
cd "$W"
git status --short | grep -v '^??' && { echo dirty; exit 1; } || true
slug="$(printf '%s' "$H" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//; s/-+$//')"
[ -n "$slug" ] || { echo "header gives an empty file name: $H" >&2; exit 1; }
mkdir -p .claude/protected-tests.d
out=".claude/protected-tests.d/${slug}.txt"
lists=(.claude/protected-tests.txt .claude/protected-tests.d/*.txt)
new=()
for f in "$@"; do
  test -f "$f" || { echo "missing $f" >&2; exit 1; }
  grep -qxF "$f" "${lists[@]}" 2> /dev/null || new+=("$f")
done
if [ "${#new[@]}" -gt 0 ]; then
  { [ -s "$out" ] || echo "# $H"; printf '%s\n' "${new[@]}"; } >> "$out"
fi
git add "$out" 2> /dev/null || true
node scripts/ci/check-repo-hygiene.mjs
git commit -q -m "chore(tests): protect the $H acceptance tests" ${FHR_TRAILERS:+-m "$FHR_TRAILERS"}
git log --oneline -1
