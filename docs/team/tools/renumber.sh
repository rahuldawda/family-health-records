#!/usr/bin/env bash
# Team lead only. renumber.sh <worktree> <old>=<new>... : git mv migrations by version, update the references in this
# branch's own non-protected files, commit. Used when a branch's migration is older than one already on main (the
# Supabase CLI refuses to apply a migration older than the last applied one) or collides with another PR's version.
# References in protected tests are left (they need an amendment), and so are other PRs' files. Env: FHR_TRAILERS.
set -euo pipefail
W="$1"; shift
cd "$W"
git status --short | grep -v '^??' && { echo "dirty"; exit 1; } || true
mapfile -t PROT < <(cat .claude/protected-tests.txt .claude/protected-tests.d/*.txt 2>/dev/null | grep -v '^\s*#' | sed '/^\s*$/d')
# Only files this branch itself changed can refer to its own migration; a global replace also rewrote other PRs' ranges (21 Dec 2026, #92 vs S5-A6).
git fetch -q origin main
mapfile -t MINE < <(git diff --name-only FETCH_HEAD...HEAD)
msg="chore(db): renumber migrations after main's newest (the deploy refuses an older version)"$'\n'
for pair in "$@"; do
  old="${pair%%=*}"; new="${pair##*=}"
  f="$(ls backend/supabase/migrations | grep "^${old}_" || true)"
  [ -n "$f" ] || { echo "no migration $old"; exit 1; }
  git mv "backend/supabase/migrations/$f" "backend/supabase/migrations/${new}_${f#*_}"
  msg+=$'\n'"- ${f} -> ${new}_${f#*_}"
  while IFS= read -r ref; do
    mine=0; for m in "${MINE[@]}"; do [ "$ref" = "$m" ] && mine=1; done
    if [ "$mine" = 0 ] || [ "$ref" = docs/stories/SLICE5_6_PLAN.md ]; then echo "  left (not this branch's, check by hand): $ref"; continue; fi
    skip=0; for p in "${PROT[@]}"; do [ "$ref" = "$p" ] && skip=1; done
    if [ "$skip" = 1 ]; then echo "  left (protected): $ref"; continue; fi
    sed -i "s/${old}/${new}/g" "$ref"
  done < <(git grep -l "$old" -- . ':!.claude' ':!docs/security/reviews' ':!docs/CI.md' ':!scripts/ci/check-migrations*' || true)
done
git add -u
git commit -q -m "$msg" ${FHR_TRAILERS:+-m "$FHR_TRAILERS"}
node scripts/ci/check-repo-hygiene.mjs
git log --oneline -1
ls backend/supabase/migrations | tail -8
