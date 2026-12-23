#!/usr/bin/env bash
# find-stale-worktrees.sh: for every worktree of this repository with uncommitted changes to tracked files, say whether
# its working tree is just an OLD COMMIT (a stale checkout: the branch moved on under it, typically because another
# worktree committed to the same branch name) or real uncommitted work. Committing from a stale checkout reverts
# everything that happened since; that is how 79a192b reverted 153 files. Read-only: `git stash create` only writes a
# dangling commit object.
set -uo pipefail
trees="$(mktemp)"; trap 'rm -f "$trees"' EXIT
git log --all --format='%T %h' > "$trees"
git worktree list --porcelain | awk '/^worktree /{print $2}' | while read -r wt; do
  [ -d "$wt" ] || continue
  [ -n "$(git -C "$wt" status --porcelain --untracked-files=no)" ] || continue
  st="$(git -C "$wt" stash create 2> /dev/null)"; [ -n "$st" ] || continue
  match="$(grep -m1 "^$(git -C "$wt" rev-parse "$st^{tree}") " "$trees" | cut -d' ' -f2)"
  if [ -n "$match" ]; then echo "STALE  $wt: working tree is commit $match; do not commit here"
  else echo "WORK   $wt: $(git -C "$wt" diff --stat HEAD | tail -1)"; fi
done
