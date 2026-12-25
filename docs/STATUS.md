# Status (25 Dec 2026, after #177)

The team merges each open PR once it is green and reviewed (owner's go-ahead, 23 Dec 2026), reports progress every day, asks when a requirement
is unclear, and assumes nothing. Older history (slices 0 to 3, deploys 1 to 3): [archive/STATUS-2026-12-20.md](archive/STATUS-2026-12-20.md).

## Where v1 stands
- **Counted per story and platform** ([stories/V1_PROGRESS.md](stories/V1_PROGRESS.md): rule, table, reasons). A criterion that is not met in what ships does not count.

| | Web (57) | Android (63) | Backend (50) | All (170) |
| --- | --- | --- | --- | --- |
| with #170 | 43, 75% | 47, 75% | 46, 92% | **136, 80%** |
| with #171 | 47, 82% | 51, 81% | 49, 98% | **147, 86%** |
| **`main` with #174 and #176** | 53, 93% | 57, 90% | 49, 98% | **159, 94%** |

- **v1** is OD-026 plus OD-036 to OD-039: digital PDFs only; confident values go into charts from the first release, doubtful ones to "Values to
  check"; a charted value can be corrected, with a reason. Deleting a reading or a report and the screen of changes are v1.1 (OD-039).
- **On `main`:** slices 1 to 5 of v1, with the new page layout (STORY-102 to 107), correcting a charted value (113, 114) and the repeat warning (010).
- **The 11 cells that are left all wait for the owner:** page removal (007, 2), values without a check (117 and 013, 5), texts for a managed adult and a child (091, 2),
  invites (067, 1), the install guide (111, 1). The table in V1_PROGRESS.md says what each needs.
- **Auto-accept is off on the server,** so every value read waits in "Values to check". See "Open owner decisions".

## Two Android faults in text fields, fixed in the PR after #177 (found 24 and 25 Dec)
- **A swipe that started on a text field did not scroll the page** when the field's text was longer than its box (009, 014, 114). It stopped the nightly run 51684946866 (job 159775084030, on d71c58d7).
  On `main`, emulator, run 51693917124: "Doctor" with a long name at 200% text 0 of 20 on the field, 20 of 20 beside it; a long reason 0 of 120 and 120 of 120. Now such a swipe scrolls the page.
- **The keyboard did not always open by itself** in "Change value" and under "Something else" (014, 114); a tap opened it. Now the native side asks for it when the sheet is ready.
- Still to do by hand before the first release: one TalkBack pass on a phone through the check of a report and the reason step.

## Deploys: read before merging anything
- A merge to `main` that touches `backend/supabase/**` or `.github/workflows/deploy-backend.yml` **deploys to the hosted Supabase project at once**
  (`deploy-backend.yml`; no approval step was seen). Last one: run 51696724668 on 5a4d361e (#177), success.
- **#171 deployed two migrations:** `20261222108000` (STORY-113 and 114) and `109000` (STORY-112). #174 and #176 have none and deploy nothing; #177 has none but put the same functions out again. No migration is waiting.
- The web app and the APK deploy only by hand (`deploy-web.yml` and `release.yml`, `workflow_dispatch`; production web needs the owner's approval).
  Docs-only merges deploy nothing. No release has been made.
- **After a restore, don't run `purge.yml`** before the open deletion requests are settled with the owner (`docs/ops/RESTORE.md`). No restore has been run on the hosted project.

## Merged on 24 and 25 Dec
"CI" is the run on the last commit of the PR.

| PR | What | CI | New migration |
| --- | --- | --- | --- |
| [#176](https://github.com/rahuldawda/family-health-records/pull/176) | on "Check this value" a quick second press can no longer confirm the next value unseen, the answers keep their place, and a save error stands straight under them (014); names, units and "Undo" stay whole and in view at large text (014, 026, 114); buttons that save, confirm or delete ignore a press that ends far from where it began, as a precaution (009, 014, Android; the test failure behind it, job log of 24 Dec, turned out to be a screen that did not scroll); an unread printed range shows its words and no status, and more forms are read (012, 015, 026, 028, 108); reload and Back in Trends (026); words typed under "Something else" are no longer lost on Android (114; on an emulator, before: 15 of 36 and 2 of 10 tries at 200% text, 2 of 9 at 100%; after: 0 of 41, run 51663953987). **Merged 24 Dec, 22:04 UTC** (d71c58d7) | 51663791403 on its head af736047, green | none |
| [#177](https://github.com/rahuldawda/family-health-records/pull/177) | release safety: the scripts that fill or empty a test database refuse one that is not on this machine; the release app no longer answers to the developer link scheme; the log check in CI no longer takes the test driver for an unknown program. **Merged 25 Dec** (5a4d361e) | 51686129604 on its head 5a51cf65, green | none |
| [#174](https://github.com/rahuldawda/family-health-records/pull/174) | the new page layout and the choice of Cool or Warm, light or dark (102 to 107); a trend opens at its top and Back returns to the pressed row (026); the picture of the row opens readable (014); the values table does not scroll sideways (015). Holds #173 (Android test dependencies without Maven downloads). **Merged 24 Dec, 12:41 UTC** (c7321be8) | 51574790312, one Android part on its second attempt (Maestro lost the emulator before the first step) | none |
| [#171](https://github.com/rahuldawda/family-health-records/pull/171) | correcting a charted value with a reason, and its record (113, 114, 059, 087 AC10); the same report as another file (010); removal on request in the database and the runbook (112 AC7); "Not optimised" only after a real failure (006); no High or Low for a result in words (014). **Merged 24 Dec, 08:42 UTC** (6d06f16d) | 51541031314, green | `108000`, `109000` |

Before that: [#172](https://github.com/rahuldawda/family-health-records/pull/172) (docs), [#170](https://github.com/rahuldawda/family-health-records/pull/170) (values saved with a report, with #167, #168 and #169) on 24 Dec;
[#166](https://github.com/rahuldawda/family-health-records/pull/166) (the order of Home) and all PRs before it by 23 Dec. Their rows are in the history of this file (7130985f).

**CI on `main`:** 6d06f16d (#171, run 51548038379) is complete and green.
- Before it, ccc9f262 (#170) and 7130985f (#172) were red in one Android part each, not because of an app test: Maven Central answered "429 Too Many Requests" (fixed with #174), and
  the creation of the emulator hung for 8 minutes (fixed with #176).

## In review, in merge order
Every required check green on the head that merges, and the reviews of docs/team/TEAM_LEAD.md recorded against that head. A claim in this file is not a review.

Only the pull request that holds this text: the test tools refuse a database that is not on this computer, the released app has no link scheme for developers (STORY-095), and this status.

Then: `fix/change-value-keyboard`, needed before the first release: on Android the keyboard opens by itself every time in "No, change it" (014; never so far) and in the reason field (114; 41 of 44 tries). Waits for its proof on an emulator (design sections 162 to 165).

Then: the switch for values without a check (117, not started, waits for the owner).
Waiting for the owner: `feat/story-067-invite-scanner`, `fix/story-051-offline-expired-session`.

## Known limits of what is built
- **Values without a check** (switch off): with the rules now built, on the synthetic set of 160 expected values, 107 are accepted on the web and 102 on Android, none of them wrong. The agreed floor is 120.
- **Page removal:** only pages that are provably blank are removed. REQ-004 also names graph and summary pages, and the app and the privacy text still do too.
- **A printed range that the app cannot read,** such as "< 150 / > 499": the app shows the printed words and no status; the key of the chart keeps "No range on report" until the owner has chosen other words.
- **A "Yes" that could not be saved** is reported on the next value's screen, under its answers, so someone at the top of it does not see it at once. The value stays in "Values to check" (accepted for v1, design section 159).
- **The keyboard on Android** does not open by itself in "No, change it", and in the reason field now and then not (3 of 44 tries). A tap opens it and nothing typed is lost. The fix is under "In review".
- **A misread printed range** cannot be corrected in the app in v1; the number can.
- **Photos and scans** are stored, their values are not read (v1.1, OD-026).
- **A report uploaded by mistake** can be removed only on request to the owner until v1.1 (OD-039).
- **The same report as another file** is not flagged when the first one was saved in Calm, because no lab name is saved there.
- **Not tried by anyone:** a real sign-in, a real phone, TalkBack on a device, a release, a backup, a restore. CI has one Android version (API 36), so older phones are tried nowhere yet.

## What blocks a release
1. **The owner's settings,** next section.
2. **Stories:** the cells marked `N` in V1_PROGRESS.md.
3. **There is no backup of the hosted database from this project yet, and a restore has never been tried.** `backup.yml` and `usage.yml` are skipped every day because their settings are missing.
4. **Gates G1 to G27** ([testing/RELEASE_GATES.md](testing/RELEASE_GATES.md)). Gate G25 reads the "done" lines below this list. G27 is new: "Same as device" on two real phones.
5. **By hand:** a real sign-in and a check on real phones; page removal and reading tried on the owner's own reports, on the owner's computer, before the first family build.

Stories marked done for gate G25:
- STORY-087: done (#171, with the check of the saved Android file from #174; web, Android and server tests green on `main` in CI run 51548038379; the Android file holds the corrections, AC10: job `android (core)` of CI run 51574790312)
- STORY-088: done (#161, and #170 for "agree again" after "Keep my account"; web, Android and server tests green in CI run 51508151164)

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
| Later | app name and package id (OD-022: ask again at 90%, which is reached, and less than 24 hours of work left), with them the App Link for invites and the install guide's pictures; the privacy contact; approval and publishing of the consent texts | the first release |

## Open owner decisions
- **Automatic acceptance:** the floor of 120 of 160 is not reached with the safe rules (above). Keep the switch off until reading improves, or accept the lower share?
  OD-006 says floors are only ever raised. Correcting is on `main` (#171); every installed app also needs a version with these rules.
- **Page removal:** only blank pages (built), or graph and summary pages too, as REQ-004 says? Every rule tried for those also removed pages with patient information.
  The sentences in the app and the privacy text change with the answer.
- **Invite scanner inside the app:** Google's scanner sends technical data to Google, which the rule against third-party analytics may not allow. Allow it, build our own with
  camera permission, or leave it to v1.1 (the phone's camera app reads the same code)?
- **Words for a printed range that was not read** (the key of the chart): "Range not compared" instead of "No range on report"? And is a range such as "Desirable < 200" to be compared, so that 210 is High?
- **Values:** three medical source sites for the clinical limits; a doctor to check the key tests, the WBC unit rule and the possible ranges; what to show for a printed High or Low without a range after a correction.
- **Correcting:** whether emergency card and profile edits need a reason (CD-Q6); the date of a report (CD-Q9, STORY-119); STORY-118 (CD-Q13); a reason when restoring (v1.1).
- **People:** cancelling an invite; the family's oldest phones; how long saved emergency cards stay readable offline; whether the date shown at the deletion request is enough.
- **Texts:** the texts for a managed adult and a child (STORY-091 AC9); the privacy text promises a reply in 7 days and a fix in 30, without an owner decision.
- **Working method:** the CI split; the pre-guard rule for `>`. **Counsel (OD-030, OD-031):** transfers abroad and the 12-month deletion record are UNVERIFIED.

## Daily and nightly runs
`purge` and `keep-alive` last succeeded on 23 Dec. `backup` and `usage` are skipped (settings). The nightly `ci` of 23 Dec (51464502757, on d9ac605c) was red; #170 holds the fixes for the causes found. The next one had not run when this was written.

## Unapplied test amendments
Scripts in `docs/testing/s*-protected-amendments/` (docs/team/TEAM_LEAD.md). These eight were checked again with `--check` on the code of #174, 24 Dec; read each before applying:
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
