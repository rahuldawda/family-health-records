# Status (23 Dec 2026, about 17:45 UTC)

The team merges each open PR once it is green and reviewed (owner's go-ahead, 23 Dec 2026), reports progress every day, asks when a requirement
is unclear, and assumes nothing. Older history (slices 0 to 3, deploys 1 to 3): [archive/STATUS-2026-12-20.md](archive/STATUS-2026-12-20.md).

## Where v1 stands
- **Counted per story and platform** ([stories/V1_PROGRESS.md](stories/V1_PROGRESS.md): rule, table, reasons; `main` at 6905dba1): web **30 of 57 (53%)**,
  Android **33 of 63 (52%)**, backend **41 of 50 (82%)**. With today's four open PRs merged: 56%, 56% and 86%.
- **v1** is OD-026 plus OD-036 to OD-039: digital PDFs only; confident values go into charts from the first release, doubtful ones to "Values to
  check"; a charted value can be corrected, with a reason. Deleting a reading or a report and the screen of changes are v1.1 (OD-039).
- **The largest gap:** no app calls the parser and no client writes `lab_values`, so an uploaded report shows no values yet. STORY-108 (S5-A12) is
  built on two branches and not merged. Its golden floor is not met: 116 of 160 against 120 (team lead's note, 23 Dec). Only the owner can change that floor.
- **Auto-accept is off on the server** and stays off until STORY-117 switches it on. STORY-108 needs findings N1 to N5 and N7 of the security review first.
- **On `main`:** slices 1 to 4, and from slice 5: S5-0a, S5-0b, S5-A1 to A11, S5-B1 to B7, S5-B9, the update check (STORY-089) and the privacy
  contact line (STORY-109). Layout C and the Cool/Warm choice (STORY-102 to 107) are specified, not built.

## Deploys: read before merging anything
- A merge to `main` that touches `backend/supabase/**` or `.github/workflows/deploy-backend.yml` **deploys to the hosted Supabase project at once**
  (`deploy-backend.yml`; no approval step was seen). Latest: run 51393293975 on 6905dba1 (#155), success. Migrations on `main` go up to `20261222096000`.
- **Merge migrations in timestamp order,** one PR at a time: `097000` (#156), then `105000` (#158). On branches: STORY-108 `098000` (renumber it if #158
  merges first), STORY-110 `106100` to `106300`, then the server part of STORY-113 and 114.
- The web app and the APK deploy only by hand (`deploy-web.yml` and `release.yml`, `workflow_dispatch`; production web needs the owner's approval).
  Docs-only merges deploy nothing.
- **After a restore, don't run `purge.yml`** before the open deletion requests are checked with the owner (finding R4 of #158; fix to follow on
  `fix/story-098-restore-notes`). No restore has been run on the hosted project.

## Merged on 23 Dec 2026
- **Last:** #155 (large app update: values the app says are true after a lost answer, Android download, removed-member screen, update check, privacy
  contact, file download on the web) and #125 (values to check, S5-A11).
- **Earlier:** #154 (consent records go with the person), #138 with #153 (nightly CI, first backup run), #147 (Trends design), #119 (consent texts and their
  gates), #151 (browser shards, install guide), #150, #152, #120 (auto-accept checks, switch off), #149 with #121 and #100 (Android in parallel parts,
  duplicates, suggestions), #140, #148, #145, #142, #113 (reports), #146, #143, #144, #141, #136, #139, #137, #105 (Trends), and in the night #129 to #135.
- **CI on `main`:** 4a3c6bfc (#154) is the last complete green run. The runs of 7b2d844e (#125) and 6905dba1 (#155) had not finished at 17:40 UTC.
  The last commit of #155 passed every job before its merge.

## Open PRs, in merge order
Every required check green on the head that merges, and the reviews of docs/team/TEAM_LEAD.md recorded against that head. A claim in this file is not a review.

| # | PR | Waits for |
| --- | --- | --- |
| 1 | [#156](https://github.com/rahuldawda/family-health-records/pull/156) a corrected number clears the misread High or Low (STORY-014), 4deefe51 | CI (running). Security approved. **Deploys** |
| 2 | [#114](https://github.com/rahuldawda/family-health-records/pull/114) health summary on Home (STORY-028), 2ee84b2e | CI (queued); design on this head. Security approved, one Low (H2) goes to the next app batch |
| any | [#157](https://github.com/rahuldawda/family-health-records/pull/157) removal on request, and deleted files really leave Backblaze, fa761a01 | CI (queued). Security approved; compliance approved the runbook at 59d88f60. Turns `usage.yml` on once its settings exist |
| 3 | [#158](https://github.com/rahuldawda/family-health-records/pull/158) replay deletions after a restore (STORY-098), 09e57fce | #156 first; CI (queued). Security approved. **Deploys** |
| next | `lead/docs-dec24`, all docs branches of today | this file, then a PR. Not in it yet: `docs/security-dec23` |

## Work on branches, no PR yet
| Branch | What it is | State |
| --- | --- | --- |
| `app/batch-dec24` | next app batch: buttons and flows of STORY-088, "ask to remove" line (114 AC15), an old emergency draft no longer overwrites a newer card | ready at 63eb89d3; takes H2 of #114; after #114 |
| `feat/s5-a12-save-values`, `fix/a12-wrong-sample-or-person` (holds the first) | read and save values (STORY-108), findings N1 to N5 and N7 | in work; the golden floor (above) |
| `feat/s5-b10-see-on-report` | "See on report" on the web (STORY-015) | built, 6f18a105, design is checking it; needs STORY-108. Android not started |
| `feat/story-110-agree-again-ui` (holds the database part) | agree again after a policy change (STORY-110, 101 AC10) | in work, d7fe6c49 |
| `qa/corrections-tests`, `qa/corrections-tests-v11` | tests for correcting (v1) and deleting (v1.1) | written; the server part of 113 and 114 is being built and is not pushed |
| `feat/signed-values`, `qa/signed-values` | results printed as "<50" or ">100" in Trends and Home | in work, on top of #114; before the first family build |
| `docs/design-emergency-form-end` | the end of the emergency form | design done, app work started, not pushed |
| `feat/s5-b9-followups` (holds `fix/story-057-update-app-screen`) | "update the app" screen (057 AC5); unfinished uploads out of lists, years and counts | needs `main` merged in; **not** in #155 |
| `qa/s5-120-amend` | test amendment for the Home order (STORY-120) | the change itself is not started; after #114 |
| `fix/story-058-sheet-scroll`, `fix/web-invites-loading` | small app fixes | not in a batch yet |
| `clinical/range-scale-mismatch` | wider range checks | not used: its limits need an official source (blocked hosts, see owner decisions) |
| `fix/story-051-offline-expired-session` | the saved emergency card when the session has expired offline | waits for an owner decision |

## What blocks a release
1. **Owner:** app name and package id (OD-022: ask again when v1 is at 90% and less than 24 hours of work are left); the privacy contact name and address;
   one approval round for the consent and privacy texts, with the texts for a managed adult and a child (STORY-091 AC9); then publishing them.
2. **Stories:** 108, 110, 113, 114, 117, 098, and the rest of the `N` rows in V1_PROGRESS.md.
3. **Backups:** `backup.yml` and `usage.yml` are skipped every day because their repository settings are missing. **There is no backup of the hosted database
   from this project yet, and a restore has never been tried.** Steps: [OWNER_RELEASE_SETUP.md](OWNER_RELEASE_SETUP.md).
4. **Before the first real report:** set "Keep only the last version of the file" on the bucket `documents-overflow` (step in #157).
5. **Install guide:** three marked places: app name, web address, pictures. **Hosted project:** the sign-in settings of G26; whether pg_graphql is on; what the log keeps.
6. **Gates G1 to G26** ([testing/RELEASE_GATES.md](testing/RELEASE_GATES.md)). Gate G25 reads "done" lines for STORY-087 and STORY-088 in this file. They are left
   out on purpose: neither story is complete.
7. **By hand:** a real sign-in and a check on real phones; the signing secrets exist only in the GitHub environment `production`.

## Open owner decisions
Answered on 23 Dec: auto-accept from the first release, correcting, deleting later (OD-036 to OD-039). Layout C, STORY-010 and the scanner in the app stay in v1.
- **Values:** allow three medical source sites for the clinical limits, or accept a lower golden floor for now; a doctor to check the key tests, the WBC unit rule and
  the possible ranges; what to show for a printed High or Low without a range after a correction.
- **Correcting:** whether emergency card and profile edits need a reason (CD-Q6); the date of a report (CD-Q9, STORY-119); STORY-118 (CD-Q13); a reason when restoring (v1.1).
- **People:** cancelling an invite; the family's oldest phones; how long saved emergency cards stay readable offline; whether the date shown at the deletion request is enough.
- **Texts:** the privacy text promises a reply in 7 days and a fix in 30, without an owner decision.
- **Working method:** the CI split; the pre-guard rule for `>`. **Counsel (OD-030, OD-031):** transfers abroad and the 12-month deletion record are UNVERIFIED.

## Nightly runs
`keep-alive` and `purge` succeed daily. The nightly `ci` was cut off on 20, 21 and 22 Dec; #138 has the fix, and no nightly run has happened since.

## Unapplied test amendments
Scripts in `docs/testing/s*-protected-amendments/` (docs/team/TEAM_LEAD.md). Checked with `--check` on 23 Dec, read each before applying:
- **Would still apply:** `s3` `amend-handover-email`, `amend-ui-contract-nav`, `amend-web-run-2`; `s4` `amend-age-gate-live-consent`; `s5` `amend-b3-db-selfcheck-host`.
- **No longer apply:** `s5` `amend-001-csp-source`, `amend-067-065-wait-for-signin-before-link`, `amend-a3-dist-scan-parser`.

## Old branches
This session cannot delete branches; the owner can, in the GitHub UI. 71 branches are fully in `main` (`git branch -r --merged origin/main`). Not in `main` and no longer
needed: `wip/2026-12-23/*` (13; read before reusing), `proof/*`, `prep/*`, `ci/e2e-storage-proof`, `test/android-font-scale-proof`, `test/001-csp-source`,
`test/s4-10-delete-account`, `test/s5-a5-android-engines`, `test/s5-artefact-markers`, `feat/slice-1-skeleton-jgttrt`, `feat/s5-b10-report-page`,
`dependabot/*` (Expo pins the versions, ADR-001).

## Known traps
- **Stale checkouts revert other people's work** (four times). CI fails a PR that reverts `main` (#133). Before every push: `git fetch`, then
  `git diff --stat origin/<branch>..HEAD`. Never commit from an old worktree.
- **Android CI** takes long and `adb: device offline` is retried. `android-flows.yml` runs chosen flows only. A failing job no longer cancels the others.
- **Maestro:** use `scrollUntilVisible` below the fold, in both directions; `hideKeyboard` sends Back and cancels an upload; a tap under the status bar does nothing.
- **WebKit** catches real bugs that Chromium does not; `loading="lazy"` images can stay at size 0.
- **Local database:** an existing stack does not re-apply an edited migration: `pnpm test:local <suite> --fresh-stack`.
- **The pre-guard hook** blocks a command that names a protected test together with a write-like token. Run protected specs by test name.
- **Cloud container:** it restarts often; start Docker with `nohup dockerd &`. Facts from sites it cannot reach are marked UNVERIFIED or were checked on 19 Dec 2026.

More open follow-ups from the reviews: [team/OPEN_FOLLOWUPS.md](team/OPEN_FOLLOWUPS.md).
