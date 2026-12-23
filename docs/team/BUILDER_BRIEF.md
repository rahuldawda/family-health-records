# Common brief for builders, test writers and reviewers

The team lead links this file in every brief, next to the task-specific part (template in TEAM_LEAD.md). CLAUDE.md's rules
apply as well; this file adds the practical ones that agents kept tripping over in slices 4 and 5.

## Setup
- Node 26 and pnpm 12.30.1 (CLAUDE.md, "Commands"); set `TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1`.
- Work in your OWN worktree, outside `.claude/` (the hook blocks writes there), with your own local branch name:
  `git fetch -q origin <branch> && git worktree add ../fhr-<feature>-<role> origin/<branch>`, then
  `git checkout -B <role>/<feature> origin/<branch>` and `pnpm install --frozen-lockfile`. Push with
  `git push origin HEAD:refs/heads/<branch>`. Never check out a branch name that another worktree has checked out, never
  use another agent's worktree, and never touch the primary checkout.
- Docker may be stopped in the cloud container. If `docker info` fails, start it (`nohup dockerd &`) and wait about
  20 s. pgTAP: `supabase start --workdir backend`, then `pnpm db:test`.

## Git
- Conventional commits, with the trailers the team lead gives you. Add files by name, never `git add -A` or `commit -a`.
- Before every push: `git fetch origin <branch> && git diff --stat origin/<branch>..HEAD`. It must list only files you
  changed. If it shows anything else, stop: reset to `origin/<branch>`, redo only your edits, commit them by name. (Stale
  checkouts reverted other people's work four times; CI now fails such a PR, see docs/STATUS.md, "Known traps".)
- Push as a command of its own. Never force-push. If the push is rejected: `git fetch origin <branch> && git merge
  --no-edit origin/<branch>`, then push again.
- Don't open, close, retitle or merge PRs, and don't turn on auto-merge: the team lead does that.

## Protected tests
- Files listed in `.claude/protected-tests.txt` and `.claude/protected-tests.d/*.txt` are QA's acceptance tests. Builders
  make them pass unchanged.
- If one is wrong, write an amendment script `docs/testing/s5-protected-amendments/amend-<name>.mjs` (copy any existing
  one: a `--check` mode, each old text found exactly once, nothing written on a mismatch) and report it. The team lead
  applies it (docs/team/tools/apply-amend.sh). A wait, scroll, selector or test-data edit is the fast path; anything that
  changes what is asserted needs the qa-lead.
- To RUN protected specs, select them by test name, with no `>` redirect in the command:
  `pnpm test:local web -- --grep "STORY-058" | tail -40`. The hook treats `>` next to a protected path as a write. Don't
  try to get around the hook in any other way.

## Rules that bite
- The repo is PUBLIC: no real health data, personal data or secrets, and nothing from the gitignored private folder.
- No health data in logs, errors, analytics, snapshots or commit messages.
- Don't invent an API, version, limit or medical fact: verify at the source and cite URL and date, or say you couldn't.
- Migrations only in the timestamp range you were given. Shared files only when the brief says so.
- Story ids (STORY-xxx) in every test name.
- A database-shaped failure after a migration edit: re-run with `pnpm test:local <suite> --fresh-stack` first.
- Android flows: CLAUDE.md, "Working on shared branches", and docs/STATUS.md, "Known traps" (Maestro).

## Report
- Full report in the folder the team lead names, with the commands you ran and their real output (counts).
- Final message at most 10 lines: Result, Decision needed (question, options, recommendation), SHAs, Tests, Not run,
  Report path.
