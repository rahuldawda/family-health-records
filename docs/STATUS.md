# Status (24 Dec 2026, about 01:30 UTC)

The team merges each open PR once it is green and reviewed (owner's go-ahead, 23 Dec 2026), reports progress every day, asks when a requirement
is unclear, and assumes nothing. Older history (slices 0 to 3, deploys 1 to 3): [archive/STATUS-2026-12-20.md](archive/STATUS-2026-12-20.md).

## Where v1 stands
- **Counted per story and platform** ([stories/V1_PROGRESS.md](stories/V1_PROGRESS.md): rule, table, reasons). A criterion that is not met in what ships does not count.

| | Web (57) | Android (63) | Backend (50) | All (170) |
| --- | --- | --- | --- | --- |
| `main` at d9007ba1 (#166) | 32, 56% | 35, 56% | 43, 86% | **110, 65%** |
| with #170 | 40, 70% | 44, 70% | 46, 92% | **130, 76%** |

- **v1** is OD-026 plus OD-036 to OD-039: digital PDFs only; confident values go into charts from the first release, doubtful ones to "Values to
  check"; a charted value can be corrected, with a reason. Deleting a reading or a report and the screen of changes are v1.1 (OD-039).
- **What #170 changes most:** both apps read the values of a digital lab PDF on the device and save them with the report. Before it, an uploaded report showed no values.
- **Auto-accept is off on the server,** so every value read waits in "Values to check". What it needs is under "In review" and "Open owner decisions".
- **On `main` with #170:** slices 1 to 4, and from slice 5: S5-0a, S5-0b, S5-A1 to A12, S5-B1 to B10 except correcting a value (STORY-113, 114), the order of Home
  (STORY-120), asking people to agree again (STORY-110), the update check (089) and the contact line (109). Layout C (STORY-102 to 107) is built on a branch.

## Deploys: read before merging anything
- A merge to `main` that touches `backend/supabase/**` or `.github/workflows/deploy-backend.yml` **deploys to the hosted Supabase project at once**
  (`deploy-backend.yml`; no approval step was seen). Last one before #170: run 51464881006 on d9007ba1, success.
- **#170 deploys four migrations:** `20261222106100`, `106200`, `106300` (STORY-110) and `107000` (STORY-108). Check that its deploy run succeeded.
- **Merge the next migrations in this order:** `108000` (STORY-113 and 114), then `109000` (STORY-112).
- The web app and the APK deploy only by hand (`deploy-web.yml` and `release.yml`, `workflow_dispatch`; production web needs the owner's approval).
  Docs-only merges deploy nothing. No release has been made.
- **After a restore, don't run `purge.yml`** before the open deletion requests are settled with the owner (`docs/ops/RESTORE.md`). No restore has been run on the hosted project.

## Merged since the last status (23 Dec, 17:45 UTC)
"CI" is the run on the last commit of the PR; all ended green, #157 and #165 on the second attempt. For #170 see its row.

| PR | What | CI | New migration |
| --- | --- | --- | --- |
| [#170](https://github.com/rahuldawda/family-health-records/pull/170) | values saved with a report (STORY-108), agree again (110, 101), "See on report" on Android (015, 084), upload follow-ups. Holds #167, #168 and #169. **Merged @@170@@** | 51480769286 on c081718d, not finished when this was written | four, see above |
| [#166](https://github.com/rahuldawda/family-health-records/pull/166) | the order of Home, nothing moves when an answer arrives (STORY-120) | 51456458382 | none (a test file started a deploy) |
| [#165](https://github.com/rahuldawda/family-health-records/pull/165) | results printed with a sign ("<50") show in Trends and on Home | 51446967989 | none |
| [#164](https://github.com/rahuldawda/family-health-records/pull/164) | web: values of a report, the page view, "See on report" (015); "update the app" (057) | 51440006502 | none |
| [#163](https://github.com/rahuldawda/family-health-records/pull/163) | the duplicate check puts no hash into the log; restore checks before it commits | 51430918197 | `105100` |
| [#161](https://github.com/rahuldawda/family-health-records/pull/161) with [#114](https://github.com/rahuldawda/family-health-records/pull/114) | health summary on Home (028), delete account (088), emergency card, whom to ask to remove a report | 51430619728 | none |
| [#158](https://github.com/rahuldawda/family-health-records/pull/158) | deletions are replayed after a restore (098) | 51412533405 | `105000` |
| [#162](https://github.com/rahuldawda/family-health-records/pull/162), [#159](https://github.com/rahuldawda/family-health-records/pull/159) | docs | 51414734064, 51397859617 | none |
| [#160](https://github.com/rahuldawda/family-health-records/pull/160) | release settings and gates (112 AC1 to AC6) | 51401831878 | none |
| [#157](https://github.com/rahuldawda/family-health-records/pull/157) | removal on request; deleted files really leave Backblaze | 51392599734 | none |
| [#156](https://github.com/rahuldawda/family-health-records/pull/156) | a corrected number clears the misread High or Low (014) | 51388714115 | `097000` |

Earlier on 23 Dec: [#155](https://github.com/rahuldawda/family-health-records/pull/155) (large app update, CI 51384196736), #125, #154, #153, #138 and the PRs before them.

**CI on `main`:** ed994ff0 (#164, run 51452961542) is the last complete green run.
- d9ac605c (#165, run 51462502647) was red: web shards 2 and 10 and Android `device`. The nightly run on the same commit (51464502757) was red in web shard 2 and Android `core` and `duplicates`.
- d9007ba1 (#166, run 51464881037): no failed job at 01:24 UTC, one Android part (`suggestions`) still running.
- #170 holds the fixes for the causes found. One is not explained: a trend's tooltip that did not appear once in WebKit (shard 10).

## In review, in merge order
Every required check green on the head that merges, and the reviews of docs/team/TEAM_LEAD.md recorded against that head. A claim in this file is not a review.
None of these has a PR yet.

| # | What | Branch | Waits for |
| --- | --- | --- | --- |
| 1 | **Bundle 2** (no migration): the report list and screen say only what is true (025, 014, 057); which file may give values without a check (108); "See on report" on Home's cards (028 AC8); only blank pages are removed (007); High and Low for numbers printed with separators (014, 026, 028) | `lead/bundle-2` (not pushed yet), from `feat/reports-truthful`, `fix/a12-certain-file`, `feat/story-028-see-on-report`, `feat/story-007-page-removal`, `fix/grouped-number-status` | #170; the last reviews of the grouped numbers; the suites |
| 2 | **Correcting a charted value** with a reason, and its record (113, 114, 059, 087 AC10). **Deploys** `108000` | `feat/story-114-all` (holds `feat/story-113-corrections-db`) | Android flow gaps AC7, 9, 10, 11 and 15; an approved test amendment to apply |
| 3 | **Removal on request** in the database and the runbook (112 AC7). **Deploys** `109000` | `feat/story-112-remove-on-request` | row 2. Security and compliance approved. Takes `docs/compliance-corrections` along |
| 4 | **The same report as another file** (010) | `feat/story-010-same-report` | design's look at the last changes |
| 5 | **Layout C** and the Cool or Warm choice (102 to 107) | `feat/layout-c-2` | test amendments (`qa/layout-c-large-text`, `qa/layout-c-conflicts`), design |

Small ones: `fix/small-followups` (not pushed yet: leave-page prompt on the emergency form, a page that is not in the report is named as such) and `fix/not-optimised-chip`.
Waiting for the owner: `feat/story-067-invite-scanner`, `fix/story-051-offline-expired-session`.

## Known limits of what is built
- **Numbers printed with separators** ("1,20,000") show "No range on report" instead of High or Low, unless the report prints its own mark. Fixed in bundle 2, which must be in the first family build.
- **Values without a check:** with the rules of bundle 2, on the synthetic set of 160 expected values, 107 are accepted on the web and 102 on Android, none of them wrong. The agreed floor is 120.
- **Page removal:** today no page is removed. Bundle 2 removes only pages that are provably blank. REQ-004 also names graph and summary pages.
- **Photos and scans** are stored, their values are not read (v1.1, OD-026).
- **A report uploaded by mistake** can be removed only on request to the owner until v1.1 (OD-039).
- **The same report as another file** (row 4) is not flagged when the first one was saved in Calm, because no lab name is saved there.
- **Not tried by anyone:** a real sign-in, a real phone, TalkBack on a device, a release, a backup, a restore.

## What blocks a release
1. **The owner's settings,** next section.
2. **Stories:** the cells marked `N` in V1_PROGRESS.md.
3. **There is no backup of the hosted database from this project yet, and a restore has never been tried.** `backup.yml` and `usage.yml` are skipped every day because their settings are missing.
4. **Gates G1 to G26** ([testing/RELEASE_GATES.md](testing/RELEASE_GATES.md)). Gate G25 reads "done" lines for STORY-087 and STORY-088 in this file. Neither is written:
   STORY-087 waits for the corrections in the download (AC10); for STORY-088 every criterion is on `main`, and the team lead writes its line.
5. **By hand:** a real sign-in and a check on real phones; page removal and reading tried on the owner's own reports, on the owner's computer, before the first family build.

## Settings that only the owner can make
Step by step: [OWNER_RELEASE_SETUP.md](OWNER_RELEASE_SETUP.md). No agent can do these.

| Where | What | Why it matters |
| --- | --- | --- |
| Cloudflare | web project and address, document bucket, deploy token | the web app and new uploads |
| Backblaze | two private buckets, narrow keys, deletion rules; on `documents-overflow` "Keep only the last version of the file" **before the first real report** | backups; deleted reports really leave |
| Google Cloud | web client now; Android client once the package id is chosen | sign-in |
| Supabase | function secrets, Google provider, the sign-up hook, the sign-in settings of gate G26 (refresh-token rotation on, reuse interval 10 s); whether pg_graphql is off; what the database log keeps | sign-in, privacy |
| Own computer | backup key and Android signing key, both kept offline | nobody else can restore or sign |
| GitHub | variables and secrets for backup, usage, web deploy and release; confirm that the signing secrets are only in the environment `production` | the daily jobs, the first release |
| Later | app name and package id (OD-022: ask again at 90% and less than 24 hours of work left), with them the App Link for invites and the install guide's pictures; the privacy contact; approval and publishing of the consent texts | the first release |

## Open owner decisions
- **Automatic acceptance:** the floor of 120 of 160 is not reached with the safe rules (above). Keep the switch off until reading improves, or accept the lower share?
  OD-006 says floors are only ever raised. The switch also needs correcting (row 2) and every installed app on a version with these rules.
- **Page removal:** only blank pages (built), or graph and summary pages too, as REQ-004 says? Every rule tried for those also removed pages with patient information.
  The sentences in the app and the privacy text change with the answer.
- **Invite scanner inside the app:** Google's scanner sends technical data to Google, which the rule against third-party analytics may not allow. Allow it, build our own with
  camera permission, or leave it to v1.1 (the phone's camera app reads the same code)?
- **Values:** three medical source sites for the clinical limits; a doctor to check the key tests, the WBC unit rule and the possible ranges; what to show for a printed High or Low without a range after a correction.
- **Correcting:** whether emergency card and profile edits need a reason (CD-Q6); the date of a report (CD-Q9, STORY-119); STORY-118 (CD-Q13); a reason when restoring (v1.1).
- **People:** cancelling an invite; the family's oldest phones; how long saved emergency cards stay readable offline; whether the date shown at the deletion request is enough.
- **Texts:** the texts for a managed adult and a child (STORY-091 AC9); the privacy text promises a reply in 7 days and a fix in 30, without an owner decision.
- **Working method:** the CI split; the pre-guard rule for `>`. **Counsel (OD-030, OD-031):** transfers abroad and the 12-month deletion record are UNVERIFIED.

## Daily and nightly runs
`purge` and `keep-alive` last succeeded on 23 Dec. `backup` and `usage` are skipped (settings). The nightly `ci` of 23 Dec was the first since 20 Dec that was not cut off; it was red (above).

## Unapplied test amendments
Scripts in `docs/testing/s*-protected-amendments/` (docs/team/TEAM_LEAD.md). These eight were checked again with `--check` on 24 Dec; read each before applying:
- **Would still apply:** `s3` `amend-handover-email`, `amend-ui-contract-nav`, `amend-web-run-2`; `s4` `amend-age-gate-live-consent`; `s5` `amend-b3-db-selfcheck-host`.
- **No longer apply:** `s5` `amend-001-csp-source`, `amend-067-065-wait-for-signin-before-link`, `amend-a3-dist-scan-parser`.

## Old branches
This session cannot delete branches; the owner can, in the GitHub UI. Fully in `main`: `git branch -r --merged origin/main`. Not in `main` and no longer
needed: `wip/2026-12-23/*` (13; read before reusing), `proof/*`, `prep/*`, `ci/e2e-storage-proof`, `test/android-font-scale-proof`, `test/001-csp-source`,
`test/s4-10-delete-account`, `test/s5-a5-android-engines`, `test/s5-artefact-markers`, `feat/slice-1-skeleton-jgttrt`, `feat/s5-b10-report-page`,
`dependabot/*` (Expo pins the versions, ADR-001).

## Known traps
- **Stale checkouts revert other people's work** (four times). CI fails a PR that reverts `main` (#133). Before every push: `git fetch`, then
  `git diff --stat origin/<branch>..HEAD`. Never commit from an old worktree.
- **Android CI** takes long and `adb: device offline` is retried. `android-flows.yml` runs chosen flows only. A failing job no longer cancels the others.
  A flow is killed at its time limit even when every step passes: split it into two flows (STORY-015, #170).
- **Maestro:** use `scrollUntilVisible` below the fold, in both directions; `hideKeyboard` sends Back and cancels an upload; a tap under the status bar does nothing.
- **WebKit** catches real bugs that Chromium does not; `loading="lazy"` images can stay at size 0.
- **Local database:** an existing stack does not re-apply an edited migration: `pnpm test:local <suite> --fresh-stack`.
- **The pre-guard hook** blocks a command that names a protected test together with a write-like token. Run protected specs by test name.
- **Cloud container:** it restarts often; start Docker with `nohup dockerd &`. Facts from sites it cannot reach are marked UNVERIFIED or were checked on 19 Dec 2026.

More open follow-ups from the reviews: [team/OPEN_FOLLOWUPS.md](team/OPEN_FOLLOWUPS.md).
