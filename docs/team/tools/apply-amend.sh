#!/usr/bin/env bash
# Team lead only. apply-amend.sh <worktree> <origin-branch-with-script|-> <script-path> <commit-subject> <protected-file>...
# Applies a QA amendment script to protected tests in one commit (docs/team/TEAM_LEAD.md, "Protected-test maintenance"):
# merges the branch carrying the script (unless "-"), lifts the named files out of the protected lists for the moment
# of the edit, runs the script with --check and then for real, restores the lists, and protects the script itself by
# writing its record .claude/protected-tests.d/<script>.txt (the record is how anyone can tell a script was applied).
# The pre-guard hook reads the lists of the checkout that holds a file and of the primary checkout, so both are lifted.
# Env: FHR_PRIMARY (the primary checkout; default: the main worktree of this repository),
#      FHR_TRAILERS (optional commit trailers, one per line).
set -euo pipefail
T="$(cd "$(dirname "$0")" && pwd)"
W="$1"; B="$2"; SCRIPT="$3"; SUBJ="$4"; shift 4
cd "$W"
P="${FHR_PRIMARY:-$(git worktree list --porcelain | awk 'NR==1{print $2}')}"
git status --short | grep -v '^??' && { echo "dirty: $W"; exit 1; } || true
if [ "$B" != "-" ]; then git fetch -q origin "$B" && git merge -q --no-edit "origin/$B" || { git diff --name-only --diff-filter=U; exit 1; }; fi
names="$(mktemp)"; trap 'rm -f "$names"' EXIT
printf '%s\n' "$@" > "$names"
lists=(.claude/protected-tests.txt); [ -d .claude/protected-tests.d ] && lists+=(.claude/protected-tests.d)
plists=("$P/.claude/protected-tests.txt"); [ -d "$P/.claude/protected-tests.d" ] && plists+=("$P/.claude/protected-tests.d")
python3 "$T/lift.py" "$names" "${lists[@]}" "${plists[@]}"
rc=0
{ node "$SCRIPT" --check && node "$SCRIPT"; } || rc=$?
git checkout -- "${lists[@]}"
( cd "$P" && git checkout -- .claude/protected-tests.txt && { [ ! -d .claude/protected-tests.d ] || git checkout -- .claude/protected-tests.d; } )
[ "$rc" = 0 ] || { echo "amendment failed ($rc)"; git checkout -- . ; exit "$rc"; }
mkdir -p .claude/protected-tests.d
out=".claude/protected-tests.d/$(basename "$SCRIPT" .mjs).txt"
all=(.claude/protected-tests.txt .claude/protected-tests.d/*.txt)
grep -qxF "$SCRIPT" "${all[@]}" 2> /dev/null || { [ -s "$out" ] || echo "# amendment script $(basename "$SCRIPT")" > "$out"; echo "$SCRIPT" >> "$out"; }
[ -f "$out" ] && git add "$out"
git add "$SCRIPT" "$@"
node scripts/ci/check-repo-hygiene.mjs
git commit -q -m "$SUBJ" ${FHR_TRAILERS:+-m "$FHR_TRAILERS"}
git log --oneline -1
