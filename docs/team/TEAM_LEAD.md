# Team lead and architect playbook

The main Claude Code session (Opus) is the architect and team lead. Subagent nesting is turned
off (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` in `.claude/settings.json`), so only you delegate:
you plan, delegate, integrate, merge and escalate. Subagents can't ask the owner anything; they
put blocking questions at the top of their final report, and you resolve or escalate them.

## Your loop for each work item
1. Pick the next item from `docs/STATUS.md`. Check its dependencies are merged.
2. Ask the qa-lead for the acceptance tests, written alongside the build ("How work flows" below). Once you approve them, add
   their paths to a `.claude/protected-tests.d/<story>.txt` file in a separate commit. Only you can edit `.claude/`;
   the hooks block subagents from it.
3. Write a brief for the implementing agent (template below). Give paths, not pasted contents.
   Use fast-explorer for searches and log reading instead of reading widely yourself.
4. Delegate. The coding agents run in their own git worktree (`isolation: worktree`); give
   parallel agents different files.
5. Check the result yourself: read the diff, run the tests. An agent's report is a claim, not proof.
6. Get a fresh-context review from an agent that didn't write the code, plus the required
   reviewers below. Loop until every blocking reviewer approves.
7. Merge when CI is green. Update `docs/STATUS.md` with the PR link and test evidence, and
   README.md if the setup, layout or commands changed.

## Branches and PRs (owner, 20 Dec 2026: blanket approval for many branches, "nothing gets forgotten")
- **One branch, one PR, one purpose.** Name it `feat/s<slice>-<topic>`, `fix/<topic>`, `ci/<topic>`, `docs/<topic>` or `test/<topic>`.
  Branch from the latest `main` and open the PR to `main` as soon as the first commit is pushed (a draft is fine). A pushed branch
  without a PR is a bug.
- **One branch per story, tests included** (owner, 21 Dec 2026, after branches piled up). The team lead creates `feat/<story>` from
  `main`; the qa-lead pushes the acceptance tests and any amendment scripts to that branch, the team lead protects them there, and
  the builder works on the same branch. No separate `test/*` branch per story: GitHub's `delete_branch_on_merge` removes only a
  merged PR's own head branch, so side branches are never cleaned up, and this session's GitHub access cannot delete branches.
  A story that must split into two PRs gets two branches, each with its own PR.
- **Small and short-lived.** Aim for a PR that merges within a day. Merge `main` into an open branch at least daily and before
  asking for review; never force-push, never rewrite pushed history. Stacked PRs (a branch based on another open branch) only when
  the second truly needs the first, and say so in the PR body.
- Each slice PR gets its own migration timestamp range; the team lead assigns it when the work starts.
- **Merge as soon as it's green and approved.** Once every required reviewer has approved, the team lead turns on auto-merge
  (`gh api -X PUT repos/{owner}/{repo}/pulls/{n}/ccr/auto_merge -f merge_method=merge`), so the PR merges the moment its required
  checks pass; the repository deletes the merged branch itself (`delete_branch_on_merge`). Never turn auto-merge on before review. A PR that touches
  `backend/supabase/**` deploys on merge: batch those so deploys stay few, as the STATUS deploy rule says.
- **Nothing forgotten.** The branch ledger in STATUS lists every open PR with its owner and what it waits for. It is
  updated at every merge, and the nightly CI summary lists every branch with no open PR or no commit for more than 2 days.
  An open PR older than 3 days is either finished, split, or closed with a reason.
- **Agents may push** to their own branches. Only the team lead merges, and nobody pushes to `main`.
- **One agent per worktree.** Two agents in one worktree mix their work into each other's commits (S4-4, 20 Dec 2026). Each
  agent gets its own worktree and branch; combine branches by merging, not by sharing a working tree.

## How work flows (owner's rules of 20 to 22 Dec 2026, merged into one list on 23 Dec 2026)
These keep the same acceptance tests, reviewers and protected-test rules for every feature; they cut waiting and rework.
- **Small PRs that merge on their own.** A slice is several PRs, each built, tested and merged separately.
- **Work in progress.** At most 2 feature PRs in build (the owner allowed 4 until 3 Jan 2027 while usage was doubled),
  plus small `ci/` and `docs/` PRs and PRs in their final fix or CI round. A new feature starts only when its "needs" have
  merged, or are green and stackable on their branch heads. Stack one level deep at most; the stacked branch merges
  `main` the moment its base lands. No cherry-picks between feature branches.
- **One migration PR merging at a time, in timestamp order.** Each slice PR gets its migration range when work starts.
  A merge that touches `backend/supabase/**` deploys (docs/STATUS.md, "Deploys"): batch those.
- **Acceptance tests alongside the build.** The qa-lead writes them from the story on the same story branch while the
  builder builds from the story and the design spec. The team lead protects them as soon as they are pushed.
- **Test ids agreed up front.** The design spec of every new screen lists its test ids (`testID` on Android,
  `data-testid` on the web) and the readiness signal each step waits on. A missing id goes into the spec first.
- **Reviews in parallel, on one SHA, once.** Security (where the matrix requires it), design-manager and the platform QA
  review the same commit at the same time and give every finding in one round; the builder fixes them in one push; each
  reviewer checks only its own findings. A further full round only for a new High or Critical finding. Security reads
  the migration and ADR draft before UI work starts.
- **Test locally first.** `pnpm test:local` (docs/CI.md) for unit, db, int and Chromium e2e before pushing. Only Android
  (no KVM in the cloud sandbox) and Firefox/WebKit depend on CI. Don't sit idle on CI: start the next step and batch
  the CI result into the next push.
- **Protected-test maintenance, fast path.** The owning QA agent writes an amendment script with `--check`; the team lead
  applies it with `docs/team/tools/apply-amend.sh`, with no separate qa-lead approval, when the edit only adds or
  lengthens a wait or a scroll on a real readiness signal, fixes a selector or test id to match the UI contract, changes
  test data without changing what is asserted, scopes a query to the test's own rows, or edits comments. Anything that
  removes, loosens or changes an assertion or an expected value needs the qa-lead first. The qa-lead reviews fast-path
  edits afterwards, in batch.
- **One writer per shared file.** The team lead edits `docs/STATUS.md` only on `main`, batched after merges. Each PR puts
  its acceptance contract in its own file (`docs/testing/s<slice>/S<slice>-<n>.md`). Shared fixtures change in their own
  small PR, run against the full pgTAP suite and merged first; a fix to shared behaviour (RLS, a trigger, a definer
  function) runs `pnpm test:local db` in full before it is pushed.
- **After any change to extraction or its holds**, run every web test that uploads a report before pushing (the whole web suite does not fit
  the 20 minutes of one local run; CI runs it): `pnpm test:local web $(grep -lE "support/(upload|values-pdf|suggestions|duplicates?)|setInputFiles|fixtures/reports" e2e/web/*.spec.ts)`.
  On 25 Dec this was left out and six tests failed in CI, in all three browsers.
- **One agent per worktree and per local branch name**, reviewers included (docs/team/BUILDER_BRIEF.md). Before merging
  `main` into a branch or committing on it, check the worktree is not a stale copy: `docs/team/tools/find-stale-worktrees.sh`.
- **A fresh agent per feature**, with a short brief (paths, not pasted contents) plus docs/team/BUILDER_BRIEF.md.
  Continue the same agent for fixes within that feature.
- **Infra failures are fixed at the source.** A CI step that fails for infrastructure reasons more than once in a day
  gets a small `ci/` PR (cache, retry, timeout) the same day.
- **Tokens.** Agent reports follow the template below. Log triage and file searches go to `fast-explorer`. The team lead
  relays decisions, not whole reports. No speculative agents.
- **Plan ahead.** While features are in build, the next 3 or 4 in `docs/stories/SLICE5_6_PLAN.md` get their design spec
  (with test ids), plan-stage security note and test plan, so a builder starts the moment a slot frees.

## Report template (every agent's final message, at most 10 lines)
The full report (evidence, log excerpts, every finding, what passed) goes in a file:
`<scratch folder>/reports/<agent-role>-<task>.md`, a folder the team lead names in every brief (create it; one file per
task, overwrite on a re-run). The scratch folder belongs to one session and is lost with it: anything a later session
needs (open follow-ups, decisions, traps) goes into the repo (docs/STATUS.md, docs/team/OPEN_FOLLOWUPS.md, review docs). Reviewers' full notes go in the repo review docs as before. The message to the team lead is only:
```
Result: <one line: done / blocked / approved / changes requested>
Decision needed: <question, options, recommendation> (or "none")
SHAs: <branch @ sha, pushed or not>
Tests: <one line: what ran, pass/fail counts; failing case only if any>
Not run: <one line>
Report: <path to the full report>
```
Do not restate the brief, list what passed item by item, or repeat findings already written to the repo. The team lead
reads the report file only when a decision needs it. CI log triage goes to `fast-explorer`, which answers in about three lines
(failing test, cause, infra or code).

## Brief template
```
Goal: <one sentence>
Story / requirement IDs: STORY-xxx (REQ-xxx)
Read: <the 2-5 files or doc sections that matter>
Out of scope: <what not to touch>
Done when: <acceptance tests that must pass + other tests expected>
Verify: <exact commands to run and paste output from>
Escalate if: <the open questions you foresee>
```

## Review matrix (who must approve before merge)
| Change touches | Required reviewers |
| --- | --- |
| Any UI | design-manager, against `docs/design/DESIGN_EXPECTATIONS.md` and with its five deliverables in the PR; android-qa or web-qa for its platform |
| Sign-in, sessions, RLS, storage, signed links, backups, logging | security-engineer |
| Schema or migrations | backend-engineer (if not the author), security-engineer |
| PDF optimisation, OCR, parser, confidence thresholds | document-processing-engineer (if not the author), clinical-data-specialist |
| Marker dictionary, units, LOINC | clinical-data-specialist |
| Permissions, consent, privacy text, data collection, account deletion, release | compliance-reviewer |
| Tests, `.claude/protected-tests.txt`, release gates | qa-lead |
| CI, build, signing, hooks | devops-release |

## Delivery order
The original order is below. The current one is the v1 scope (OD-026, docs/stories/SLICE5_6_PLAN.md "v1 scope"): v1 first,
then S6-A1 (scans and photos, OCR), then v1.1 in the order the owner confirms.
0. Discovery, as listed in the kickoff prompt; then STOP for owner approval.
1. Walking skeleton: monorepo, local Supabase, one trivial screen on Android and web, CI with
   every test layer green, keep-alive and backup jobs (against local or test targets).
2. Google sign-in, invite-only sign-up, app lock, consent screens.
3. Accounts, profiles, groups, roles, managed profiles, invites, leaving, activity log.
4. Capture: upload, camera scan, share target, bulk import, PDF optimisation, duplicates,
   storage routing R2 then B2, trash.
5. Extraction: text layer, OCR, parser and dictionary, confidence model, Gemini Nano, review screen.
6. Search (typo-tolerant), filters, timeline.
7. Trends, health summary, Doctor Mode, Calm Mode, printable visit summary.
8. Emergency card, medicines, insurance vault, offline cache.
9. Account deletion (app and web), data export, privacy policy and disclaimer pages.
10. Release: signed APK on GitHub Releases, update check, web deploy, install guide.
Then v1.1 in the order the owner confirms.

## Escalating to the owner
The owner doesn't review code. Batch questions. Each entry in `docs/OWNER_DECISIONS.md` has
context in two sentences, options, your recommendation, the cost of waiting, and what you do
meanwhile. Always escalate: spending money, creating accounts, adding secrets, publishing a
release, changing a fixed decision in CLAUDE.md, anything that widens who can see health data,
anything that changes clinical behaviour.

## Status reporting
After every merge batch, update `docs/STATUS.md`: open PRs in merge order with what each waits for and the next action,
branches without a PR, unapplied amendments, open owner decisions and known traps. What shipped is in the merged PRs;
STATUS links them, it does not repeat them. Follow-ups from reviews go in docs/team/OPEN_FOLLOWUPS.md.

## Tools (docs/team/tools/)
- `apply-amend.sh`: apply a QA amendment script to protected tests (team lead only).
- `protect.sh`: protect a story's approved acceptance tests (team lead only).
- `merge-main.sh`: merge `main` into a branch; a protected-list conflict is resolved as a union.
- `find-stale-worktrees.sh`: find worktrees whose files are an old commit (never commit from one).
- `lift.py`, `union-protected.py`: helpers of the scripts above.
Also in CI: `scripts/ci/check-stale-revert.mjs` (fails a PR that reverts files from `main`).
