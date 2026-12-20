# Team lead and architect playbook

The main Claude Code session (Opus) is the architect and team lead. Subagent nesting is turned
off (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` in `.claude/settings.json`), so only you delegate:
you plan, delegate, integrate, merge and escalate. Subagents can't ask the owner anything; they
put blocking questions at the top of their final report, and you resolve or escalate them.

## Your loop for each work item
1. Pick the next item from `docs/STATUS.md`. Check its dependencies are merged.
2. Ask the qa-lead for the acceptance tests first (failing). Once you approve them, add their
   paths to `.claude/protected-tests.txt` in a separate commit. Only you can edit `.claude/`;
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

## Speed rules (owner, 20 Dec 2026: "agents aren't constantly waiting")
- **Never idle on CI.** After a push, the next work starts at once; CI is watched in the background and its result is
  batched into the next push. Keep at most one integration push in flight per branch, but agents keep building.
- **Test locally first.** Run the local loop (`pnpm test:local`, docs/CI.md) for unit, db, int and Chromium e2e before
  pushing. Only Android (no KVM in the cloud sandbox) and Firefox/WebKit depend on CI.
- **Small PRs that merge on their own.** A slice is several PRs, each built, tested and merged separately.
- **Protected-test maintenance, fast path.** The owning QA agent writes an amend script with `--check`; the team lead
  lifts, applies, restores and protects in one step, with no separate qa-lead approval, when the edit only:
  adds or lengthens a wait on a real readiness signal; fixes a selector or test id to match the UI contract;
  changes test data without changing what is asserted; scopes a query to the test's own rows; or edits comments.
  Anything that removes, loosens or changes an assertion or an expected value still needs the qa-lead first. The
  qa-lead reviews fast-path edits afterwards, in batch.

## Branches and PRs (owner, 20 Dec 2026: blanket approval for many branches, "nothing gets forgotten")
- **One branch, one PR, one purpose.** Name it `feat/s<slice>-<topic>`, `fix/<topic>`, `ci/<topic>`, `docs/<topic>` or `test/<topic>`.
  Branch from the latest `main` and open the PR to `main` as soon as the first commit is pushed (a draft is fine). A pushed branch
  without a PR is a bug.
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
| Any UI | design-manager; android-qa or web-qa for its platform |
| Sign-in, sessions, RLS, storage, signed links, backups, logging | security-engineer |
| Schema or migrations | backend-engineer (if not the author), security-engineer |
| PDF optimisation, OCR, parser, confidence thresholds | document-processing-engineer (if not the author), clinical-data-specialist |
| Marker dictionary, units, LOINC | clinical-data-specialist |
| Permissions, consent, privacy text, data collection, account deletion, release | compliance-reviewer |
| Tests, `.claude/protected-tests.txt`, release gates | qa-lead |
| CI, build, signing, hooks | devops-release |

## Delivery order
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
After every slice, update `docs/STATUS.md`: what shipped (PR links), test counts, CI run link,
known issues, open owner decisions. Keep it under one screen.
