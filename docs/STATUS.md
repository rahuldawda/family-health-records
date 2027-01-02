# Status (2 Jan 2027, with #232)

The team merges each open PR once it is green and reviewed (owner's go-ahead, 23 Dec 2026), reports progress every day, asks when a requirement
is unclear, and assumes nothing. Older history (slices 0 to 3, deploys 1 to 3): [archive/STATUS-2026-12-20.md](archive/STATUS-2026-12-20.md).

## 2 January 2027: the website update and the new look
- **Live since 2 Jan, 06:03 UTC** (deploy-web 53255061467 on 3cb23bf3): checking a whole report on one page, better reading of laboratory names, the sidebar, shorter texts, smaller PDFs (#226 to #230).
- **New look for the website and Android in one pull request (#232):** OD-066 to OD-069; STORY-107 AC7, 129, 130, 132, 133, 134. Both apps were audited against the owner's
  [design expectations](design/DESIGN_EXPECTATIONS.md) before and after the changes; the spec for both is [design/look/components.md](design/look/components.md), section 13.
- **Found by CI on #232 in WebKit and repaired:** whoever scrolled while a list loaded was thrown up the page; the "Undo" message stayed for as long as the mouse lay still on it.
- **Before the first release 0.1.0:** #232 on main, a full manual `ci` run on that commit, then `release.yml` (steps: the header of `.github/workflows/release.yml`). Not seen on a real phone yet.
- **Waiting for the owner:** the texts about privacy in the new short form (OD-045), and the design reference their expectations mention.

## Where v1 stands
- **Counted per story and platform** ([stories/V1_PROGRESS.md](stories/V1_PROGRESS.md): rule, table, reasons). A criterion that is not met in what ships does not count.

| | Web (57) | Android (63) | Backend (50) | All (170) |
| --- | --- | --- | --- | --- |
| with #170 | 43, 75% | 47, 75% | 46, 92% | **136, 80%** |
| with #171 | 47, 82% | 51, 81% | 49, 98% | **147, 86%** |
| with #174 and #176 | 53, 93% | 57, 90% | 49, 98% | **159, 94%** |
| with #179 | 54, 95% | 58, 92% | 49, 98% | **161, 95%** |
| **with #180 and #181** | 57, 100% | 61, 97% | 50, 100% | **168, 99%** |

- **v1** is OD-026 plus OD-036 to OD-039: digital PDFs only; confident values go into charts from the first release, doubtful ones to "Values to
  check"; a charted value can be corrected, with a reason. Deleting a reading or a report and the screen of changes are v1.1 (OD-039).
- **On `main`:** slices 1 to 5 of v1, with the new page layout (STORY-102 to 107), correcting a charted value (113, 114) and the repeat warning (010).
- **The 2 cells that are left** both need the owner first: the install guide (111) has the web address (1 Jan) and needs its pictures (docs/OWNER_RELEASE_SETUP.md, group 8); invites (067) need the
  signed app, then a tap in WhatsApp on a real phone.
- **Values without a check are on** from the merge of #181 (STORY-117, OD-036, OD-040): the server switch goes on with migration `20261222110000`. How to turn it off, and how to send
  accepted values back to be checked: `docs/architecture/auto-accept-floors.md` section 6.
- **The privacy and consent words of version 1:** every sentence about data and privacy, in the four texts and everywhere else in both apps, was compared with the code on 1 Jan 2027; the owner approved all new
  words (OD-048 to OD-051). The compliance-reviewer signs the texts after one last read against `main`; then they can be published (PROD_SETUP 13a).
- **"Values to check" stands above the results on Home while a value waits** (OD-046, web and Android, Standard and Calm; beside the results on a wide Standard web page). With it: a refused save no longer
  makes the card vanish from Home, a slow save no longer pulls a person back to Home from another screen, and "Try again" on the count no longer moves the results.
- **Common report titles** ("Lab Report", "Diagnostic Report", ...) no longer make a report's values wait (#183). Measured on test reports only; real reports still have to be tried on a phone.

## Two Android faults in text fields, fixed with #178 (found 24 and 25 Dec)
- **A swipe that started on a text field did not scroll the page** when the field's text was longer than its box (009, 014, 114). It stopped the nightly run 51684946866 (job 159775084030, on d71c58d7).
  On `main`, emulator, run 51693917124: "Doctor" with a long name at 200% text 0 of 20 on the field, 20 of 20 beside it; a long reason 0 of 120 and 120 of 120. Now such a swipe scrolls the page.
- **The keyboard did not always open by itself** in "Change value" and under "Something else" (014, 114); a tap opened it. Now the native side asks for it when the sheet is ready.
- Still to do by hand before the first release: one TalkBack pass on a phone through the check of a report and the reason step.

## Deploys: read before merging anything
- A merge to `main` that touches `backend/supabase/**` or `.github/workflows/deploy-backend.yml` **deploys to the hosted Supabase project at once**
  (`deploy-backend.yml`). Since 1 Jan 2027 it waits for the owner's approval first: `production` has a required reviewer (`settings-check`, run 53109683126). Last one: run 53035349008 on 0ee41834 (#212), success: migration `20261222113000`, and the quick check after it passed.
- **#171 deployed two migrations:** `20261222108000` (STORY-113 and 114) and `109000` (STORY-112). #174 and #176 have none and deploy nothing; #177 has none but put the same functions out again; #179 has none either. **#181 deployed two:** `20261222110000` (the switch) and `20261222111000` (the way back). #180 has none.
- The web app and the APK deploy only by hand (`deploy-web.yml` and `release.yml`, `workflow_dispatch`; production web needs the owner's approval).
  Docs-only merges deploy nothing. No release has been made.
- **After a restore, don't run `purge.yml`** before the open deletion requests are settled with the owner (`docs/ops/RESTORE.md`). No restore has been run on the hosted project.

## Merged on 24 and 25 Dec
"CI" is the run on the last commit of the PR.

| PR | What | CI | New migration |
| --- | --- | --- | --- |
| [#185](https://github.com/rahuldawda/family-health-records/pull/185) | "Values to check" stands above the results on Home while a value waits (OD-046; 120, 028, 117, web and Android); a refused save keeps the card, a slow save no longer pulls a person back to Home, "Try again" no longer moves the results. **Merged 25 Dec, 17:06 UTC** (912409d5) | 51808091973 on its head 8f5f1eff, green | none |
| [#182](https://github.com/rahuldawda/family-health-records/pull/182) | the install guide's pictures are taken on the emulator, with made-up data, and checked for cut edges (111). The web address and the last pictures are still to come. **Merged 25 Dec, 16:42 UTC** (627f765d) | 51806009628 on its head 58a3b453, green | none |
| [#184](https://github.com/rahuldawda/family-health-records/pull/184) | CI only: one more try when the Android test driver does not start; longer time limits for two groups of flows; the security scan no longer uploads the copy of its database it does not need, which had hung. **Merged 25 Dec, 15:18 UTC** (251e641c) | 51799063041 on its head f33be543, green | none |
| [#183](https://github.com/rahuldawda/family-health-records/pull/183) | common report titles no longer make a report's values wait; long lines are read cell by cell (117). **Merged 25 Dec, 13:10 UTC** (7a0d8331) | 51780243822 on its head b858d89f, green | none |
| [#181](https://github.com/rahuldawda/family-health-records/pull/181) | values the app is sure of go into the charts without a check (117, 013; OD-036, OD-040). **Merged 25 Dec, 10:31 UTC** (848b9610); its merge turned the switch on in the hosted database | 51764116954 on its head 225bc709, green | `110000`, `111000` |
| [#180](https://github.com/rahuldawda/family-health-records/pull/180) | the privacy and consent words of version 1, approved by the owner (091; OD-045). **Merged 25 Dec, 09:17 UTC** (38937eeb) | 51751518549 on its head 2c797322, green | none |
| [#179](https://github.com/rahuldawda/family-health-records/pull/179) | the owner's decisions OD-040 to OD-044; the real package id; only blank pages are removed (007); an invite link waits while a screen holds unsaved work, and the release publishes the file that lets a link open the app (067); true words in an empty health summary (028) and small web faults (014, 015); three tests that failed by chance. **Merged 25 Dec, 08:59 UTC** (0cbe23ed) | 51751411619 on its head 3ceae770, green | none |
| [#178](https://github.com/rahuldawda/family-health-records/pull/178) | Android text fields: a swipe that starts on a field with long text scrolls the page, and the keyboard opens by itself in "Change value" and "Something else" (009, 014, 114); the test set-up closes the app before it empties the database (a deadlock stopped one Android part); 24 more Android flows are protected. **Merged 25 Dec, 04:10 UTC** (f2641491) | 51715372642 on its head e7a0354b, green | none |
| [#176](https://github.com/rahuldawda/family-health-records/pull/176) | on "Check this value" a quick second press can no longer confirm the next value unseen, the answers keep their place, and a save error stands straight under them (014); names, units and "Undo" stay whole and in view at large text (014, 026, 114); buttons that save, confirm or delete ignore a press that ends far from where it began, as a precaution (009, 014, Android; the test failure behind it, job log of 24 Dec, turned out to be a screen that did not scroll); an unread printed range shows its words and no status, and more forms are read (012, 015, 026, 028, 108); reload and Back in Trends (026); words typed under "Something else" are no longer lost on Android (114; on an emulator, before: 15 of 36 and 2 of 10 tries at 200% text, 2 of 9 at 100%; after: 0 of 41, run 51663953987). **Merged 24 Dec, 22:04 UTC** (d71c58d7) | 51663791403 on its head af736047, green | none |
| [#177](https://github.com/rahuldawda/family-health-records/pull/177) | release safety: the scripts that fill or empty a test database refuse one that is not on this machine; the release app no longer answers to the developer link scheme; the log check in CI no longer takes the test driver for an unknown program. **Merged 25 Dec** (5a4d361e) | 51686129604 on its head 5a51cf65, green | none |
| [#174](https://github.com/rahuldawda/family-health-records/pull/174) | the new page layout and the choice of Cool or Warm, light or dark (102 to 107); a trend opens at its top and Back returns to the pressed row (026); the picture of the row opens readable (014); the values table does not scroll sideways (015). Holds #173 (Android test dependencies without Maven downloads). **Merged 24 Dec, 12:41 UTC** (c7321be8) | 51574790312, one Android part on its second attempt (Maestro lost the emulator before the first step) | none |
| [#171](https://github.com/rahuldawda/family-health-records/pull/171) | correcting a charted value with a reason, and its record (113, 114, 059, 087 AC10); the same report as another file (010); removal on request in the database and the runbook (112 AC7); "Not optimised" only after a real failure (006); no High or Low for a result in words (014). **Merged 24 Dec, 08:42 UTC** (6d06f16d) | 51541031314, green | `108000`, `109000` |

Before that: [#172](https://github.com/rahuldawda/family-health-records/pull/172) (docs), [#170](https://github.com/rahuldawda/family-health-records/pull/170) (values saved with a report, with #167, #168 and #169) on 24 Dec;
[#166](https://github.com/rahuldawda/family-health-records/pull/166) (the order of Home) and all PRs before it by 23 Dec. Their rows are in the history of this file (7130985f).

**CI on `main`:** 912409d5 (#185, run 51819276239), 627f765d (#182, run 51816342268) and 251e641c (#184, run 51805979389) are complete and green. Two runs before them were not. On 7a0d8331 (#183, run 51790259496) the security scan hung and one Android flow ran into its time limit; both fixed with #184.
On 848b9610 (#181, run 51770966210) an Android flow had too little time to scroll to the "Values to check" card at 200% text (job 160065962349); fixed with #183.

## In review
The lines marked "In review" under "Daily and nightly runs". A PR merges when every required check is green on the head that merges, and the reviews of docs/team/TEAM_LEAD.md are recorded against that head. A claim in this file is not a review.

On 1 Jan 2027, after #222:
- **#223:** hidden details (place, camera, comments) leave the photos inside a PDF too; the nightly job deletes expired invite claims of people who never signed in; typed allergies, conditions and medicines
  are not remembered by the browser or autofill; error messages of app traffic stay out of the Postgres log. Two migrations. Known: a PDF with many uncompressed page pictures is slower to clean (not measured on a phone).
- **The words of 1 January** (OD-048 to OD-051) in both apps, with new versions of all four consent texts; the owner's family copy leaves out people whose consent was withdrawn, and now holds the
  emergency cards, which the file always promised and never had (STORY-087 AC13, AC14); the number of people on the family consent page shows only when somebody joins.

Left to v1.1 (OD-042): `feat/story-067-invite-scanner`. Waiting for the owner: `fix/story-051-offline-expired-session`.

## Known limits of what is built
- **Values without a check:** a value goes in only when its sample, its person and the lines around it are known; anything else waits. No real report has been measured, so real ones may wait more often. With these rules, on the synthetic set of 160 expected values, 107 are accepted on the web and 102 on Android, none of them wrong. The owner accepted these two numbers as the floor (OD-040); they are only ever raised.
- **Page removal:** only pages that are provably blank are removed; graph and summary pages stay (OD-041).
- **A printed range that the app cannot read,** such as "< 150 / > 499": the app shows the printed words and no status; the key of the chart keeps "No range on report" until the owner has chosen other words.
- **A "Yes" that could not be saved** is reported on the next value's screen, under its answers, so someone at the top of it does not see it at once. The value stays in "Values to check" (accepted for v1, design section 159).
- **A misread printed range** cannot be corrected in the app in v1; the number can.
- **Photos and scans** are stored, their values are not read (v1.1, OD-026).
- **A report uploaded by mistake** can be removed only on request to the owner until v1.1 (OD-039).
- **The same report as another file** is not flagged when the first one was saved in Calm, because no lab name is saved there.
- **Not tried by anyone:** a real sign-in, a real phone, TalkBack on a device, a release, a restore of the hosted project. CI has one Android version (API 36), so older phones are tried nowhere yet.

## What blocks a release
1. **The owner's settings,** next section.
2. **The privacy and consent texts:** all five are signed off (1 Jan); they are published by hand after the backend deploy (PROD_SETUP.md 13a). **Stories:** the cells marked `N` in V1_PROGRESS.md.
3. **Backup: runs since 1 Jan 2027.** First real runs, all green: `backup` 53126260284, `restore-test` 53126478472 (a fresh copy of the hosted database, locked, opened and loaded into a throwaway database: PASS), `usage` 53126480639 (R2's size and public access are not checked, on purpose: gate G19). Nobody has opened a real backup with the owner's own key yet.
4. **Gates G1 to G27** ([testing/RELEASE_GATES.md](testing/RELEASE_GATES.md)). Gate G25 reads the "done" lines below this list. G27 is new: "Same as device" on two real phones.
5. **By hand:** a real sign-in and a check on real phones; page removal and reading tried on the owner's own reports, on the owner's phone or a computer that only the family manages (OD-047), before the first family build.

Stories marked done for gate G25:
- STORY-087: done (#171, with the check of the saved Android file from #174; web, Android and server tests green on `main` in CI run 51548038379; the Android file holds the corrections, AC10: job `android (core)` of CI run 51574790312)
- STORY-088: done (#161, and #170 for "agree again" after "Keep my account"; web, Android and server tests green in CI run 51508151164)

## Settings that only the owner can make
Step by step: [OWNER_RELEASE_SETUP.md](OWNER_RELEASE_SETUP.md). No agent can do these.

| Where | What | Why it matters |
| --- | --- | --- |
| Cloudflare | **done 1 Jan**: web project and address, bucket `fhr-documents-eu` in Western Europe, deploy token | the web app and new uploads |
| Backblaze | **done 1 Jan** with `ops/setup/backblaze.mjs`, in Europe: two private buckets, narrow keys, deletion rules; on `documents-overflow` "Keep only the last version of the file" **before the first real report** | backups; deleted reports really leave |
| Google Cloud | **done 1 Jan**: web client; Android client with the package id of OD-043 and the signing key's fingerprint, its id added in Supabase (the owner's word) | sign-in |
| Supabase | **done 1 Jan** (pictures seen by the team lead): function secrets, Google as the only way to sign in, the sign-up hook, manual linking and anonymous sign-in off. Also 1 Jan: refresh-token protection on with 10 s, only the schema `public` in the Data API (both the owner's word); pg_graphql off and the log settings read (picture). Left: point 8 of gate G26, after the first owner joins | sign-in, privacy |
| Own computer | **done 1 Jan**: backup key and Android signing key, made with `ops/setup/keys.mjs`, locked copies in the owner's own Google Drive and on their phone (OD-047) | nobody else can restore or sign |
| GitHub | **done 1 Jan** (`settings-check`, run 53127134479): variables and secrets for backup, usage, web deploy and release, the App Link fingerprint too; the rule `release tags` locks published version numbers (the owner's word) | the daily jobs, the first release |
| GitHub | **done 1 Jan**: the secrets `PRIVACY_CONTACT_NAME` and `PRIVACY_CONTACT_EMAIL` (OD-044; the values are never written into this repository) | the privacy contact in both apps |
| Later | the install guide's pictures; publishing of the consent texts. App name and package id are chosen (OD-043) | the first release |

## Open owner decisions
Answered on 25 Dec: the floor for values without a check (OD-040), which pages are removed (OD-041), the invite scanner (OD-042), app name and package id (OD-043), the privacy contact (OD-044), the privacy and consent words (OD-045). Still open:

- **Words for a printed range that was not read** (the key of the chart): "Range not compared" instead of "No range on report"? And is a range such as "Desirable < 200" to be compared, so that 210 is High?
- **Values:** three medical source sites for the clinical limits; a doctor to check the key tests, the WBC unit rule and the possible ranges; what to show for a printed High or Low without a range after a correction.
- **Correcting:** whether emergency card and profile edits need a reason (CD-Q6); the date of a report (CD-Q9, STORY-119); STORY-118 (CD-Q13); a reason when restoring (v1.1).
- **People:** cancelling an invite; the family's oldest phones; how long saved emergency cards stay readable offline; whether the date shown at the deletion request is enough.
- **Texts:** the texts for a managed adult and a child (STORY-091 AC9); the privacy text promises a reply in 7 days and a fix in 30, without an owner decision.
- **Working method:** the CI split; the pre-guard rule for `>`. **Counsel (OD-030, OD-031):** transfers abroad and the 12-month deletion record are UNVERIFIED.

## Daily and nightly runs
- **Merged with #205:** Android export: when an export fails behind the question "Stop making your file?", the question closes; after Stop, a late report of progress no longer covers the name of the file that is left, and Back leaves (STORY-087).
- **Merged with #206:** Android export: after Stop left a file behind, "Try again" works at once (it waited for the stopped export, without a time limit); Stop also ends the download; the note for the next start keeps the name of every file that may be half written (STORY-087).
- **Merged with #207:** Android export: the file's name holds the time, so two exports of one day have different names; the notice at the next start says how many files may be left; the web download is named after the day in India (STORY-087).
- **Merged with #210:** the export screen says "Checking your last export..." until it knows, says so when it could not find out, and no longer claims "never" when the log simply keeps 12 months (STORY-087); Activity names a saved emergency card and an undone consent withdrawal (STORY-071); on Android the note of a leftover export file counts a name only once it is stored.
- **Merged with #211:** on the web the browser's Back and Escape are off while a correction is saving. Back closed the sheet, and the old number stayed although the new one was saved; Chrome closed the sheet and the "Withdraw consent" dialog by itself on the third Escape in a row (STORY-114, STORY-101).
- **Web preview online** (1 Jan, `deploy-web` run 53113881029): https://preview.fhr-web.pages.dev. Opened in Chromium at two sizes: the first page, the privacy page and the page about deleting an account load, without a console error or a request to another host, with the expected security headers. Nobody can sign in there, and its texts are not signed off: not for the family.
- **Merged with #222** (1 Jan, run 53129271370): a failed migration or restore can't put a stored value into the public logs on GitHub (STORY-097, STORY-098). `restore-test` 53134032434 on the merged code: PASS, and the
  server wrote nothing to the log after the restore began. Its deploy waits for the owner and holds no migration.
- **Merged with #220** (1 Jan, run 53114746399, first attempt): one command makes the backup key and the signing key (OD-047). Tried with the real programs on Linux and Windows (run 53114005952); a real download from Google Drive is not proven yet.
- **Merged with #219** (1 Jan, run 53110138737): one command sets up Backblaze. The owner ran it on the real Backblaze on 1 Jan: every step passed, the upload check for the web address too. Its first CI run was red in `unit`: the helper held a second copy of the 9 GB limit (STORY-099 AC4).
- **Merged with #218** (1 Jan, run 53104484605): `settings-check`, which says for each setting on GitHub if it is set, missing or in the wrong place, never its value. It found that `production` had no required reviewer; the owner has set one.
- **Merged with #217** (1 Jan, run 53089251716, first attempt): no person's name and no report date in a browser tab title, which the browser keeps in its history (STORY-096, `STORY-096.tab-titles`); the Trash dates of STORY-009 come from the day of the run (they would have failed from 13 Jan); Trends' history entry and title are checked for health words (STORY-026 AC-8); the page stays when the not-saved note goes (STORY-011); all unit suites of the apps pass with the clock 15 and 400 days ahead. `main` after #216: run 53087577768, success.
- **Merged with #216** (1 Jan, run 53081081869, first attempt): at 200% text a button or picture beside words goes under them, so a medicine's name on the emergency card form is not broken in two (STORY-050, 058, 014, 102, 073; sizes measured with React Native's layout source, not seen on a phone); the two reads behind the sign-in are asked once more when an answer is lost, and a failed one logs its HTTP status and duration (STORY-100, STORY-088).
- **Merged with #215** (1 Jan, run 53072119546): on Android a change of the phone's text size no longer re-opens the screen, so an upload in progress and typed words are kept, and the layout follows to large text and back, in Standard and Calm (STORY-001, STORY-073; group `text_size`, on the emulator). Its first run found two tabs off the screen after the way back; a wrong height in Calm with the same cause was found with React Native's own layout source. `android (suggestions)` passed only on a re-run: an emulator had stopped at sign-in, cause not proven (OPEN_FOLLOWUPS.md).
- **Merged with #214:** on Android every screen starts below the phone's clock and battery, so nothing starts or scrolls behind them (STORY-001; unit tests with a 48 dp bar; not seen on a phone yet, see OPEN_FOLLOWUPS.md). On the web the lists of people in "Add a report" are plain groups of choices for screen readers. CI run 53052781880 on a1e147c0 is green, all Android flows included; the new axe test of those screens passed in Chromium, Firefox and WebKit.
- **Merged with #213:** leaving the check screen without saving says "The report was not saved." (STORY-011, docs/design/contracts/UPLOAD-LEAVE.md, part A; web and Android). On the web the note never covers "Add a report", and notes and the page's end stay clear of the bottom bar at large text. CI run 53043147622 on 3a5ce8c9 is green: the new web test passed in Chromium, Firefox and WebKit, and the Android cancel flow found the note. Not tried: Back on a real phone, TalkBack.
- **Merged with #212:** a login accepts only the Google account it was made with (STORY-086 AC9). Supabase Auth lets another Google account with the same email address into a member's login by itself, and lets a session add one. A database rule refuses both (migration `20261222113000`,
  on the hosted database), each deploy reads that "Confirm email" is on and passkeys are off, and `docs/ops/NEW_GOOGLE_ACCOUNT.md` says how to move a person to a new Google account. Nobody was exposed: the hosted project has no users yet. The first deploy
  answered `ok`: the hosted project allows the rule, "Confirm email" is on, passkeys are off. Still to do there once the first owner has joined: the three checks at the end of that page (gate G26).
- **`main` was red after #211** (run 53019883876, android (core), job 164183802410): the Android test of "About you" typed 1 January of next year as a date in the future, on an evening when that was already today in India. The app was right. Fixed with #212 (test data).
- **Merged with #203:** Activity says that the owner started an export of the family's records; it said "made a change" (STORY-087, web and Android).
- **Merged with #204:** "Last export" and the 3-month reminder count a saved export only (STORY-087 AC11). They read the entry of the start, so an export that failed looked like a copy that exists. One migration, `20261222112000`, is on the hosted database. Exports made before it do not count: "You have not exported yet." until the next saved one.
- **Merged with #202:** two lint guards (STORY-096): the report code of core cannot reach the network, the disk or a process, and the apps cannot read PostgREST's `details` or `hint`.
- **Merged with #201:** i18next 27.2.17 (GHSA-w4q2-6pcp-m7vr) and react-i18next 18.0.5, with `minimatch` past its three moderate advisories; `pnpm audit` reports nothing. The update alone (#200) went red in one web test: the picture of a row
  was still loading after 5 s (job 163811197041). The app gives a picture up to 25 s before it says that it could not show it, so the test now waits 20 s. Why that one load was slow is not known.
- `ci` on `main` after #213 (53049068791) and after #214 (53058465251), the nightly after #214 (53058482017), and after #215 (53080442917): complete and green.
- `ci` on `main` after #212 (53035349015, on 0ee41834): complete and green.
- `ci` on `main` of 31 Dec: complete and green after each merge: #198 (52900593485), #199 (52911186935, Supabase CLI 3.8.0), #201 (52925374358), #202 (52935096397), #203 (52945460931), #204 (52949093866) and #205 (52967020971). After #206 (52968993478) two web tests and one Android flow failed. The first web test failed in its set-up: `create-upload` answered 503 while the local functions server retired its workers (job 164022595323). The same test passed in the runs of #206 and #207. Since #208 the set-up helper says in the log what such an answer held, so that the cause can be proven. A second web test of that run reached its limit of 30 s (job 164022595388, WebKit, the report page): it loads five pages with pictures and is the first WebKit test of its shard, which starts cold (7 to 15 s in three other runs). Since #208 it is two tests, with every check kept, and a picture may take 20 s as in the other picture tests. The Android flow (job 164032255184, `check-notices`): the connection to the emulator dropped before its first step, and the one retry began on the launcher because the warm-up pressed Home, while this flow goes on from an open screen. Since #209, before such a retry the app stays in front (docs/CI.md). None of the three points to a fault of the app; which page was slow in the second is not known. That run is not repeated: the run after #207 (52977728155) holds the same tests and is green, and so are those after #208 (52987572351) and #209 (53000219173).
`purge` and `keep-alive` last succeeded on 31 Dec; `backup`, `restore-test` and `usage` on 1 Jan (their first runs).
- Nightly `ci` of 31 Dec (52867928825, on 9ed627de): red in `android (check-notices)`, in the test set-up, not in the app: the reset of the test database before the 117 flow ended with "deadlock detected" (job
  163675110082). The app of the flow before was still open. Nine resets of the Android scripts did not close it first; now all do, a test checks it, and the reset runs again on exactly that error
  (docs/CI.md, "Resets and an open app"). The full runs on the same commit of 29 Dec (52487511751) and 30 Dec (52641286549) were green.
- 31 Dec, on #198: `security` went red on two new high advisories for `ws` (GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), which only the build and developer tools of Expo and React Native use. Fixed in the
  lockfile: 7.5.16 and 8.23.4.
- `ci` on `main` of 29 Dec after #196 (52474676684, on 90dd97a8; no app code differs from b222cb7b, whose full run 52464167322 was green): red in `android (appearance)`. The test tool's helper on the
  emulator did not start, and the one retry ran before it was back (job 162341141361); no step of the flow had run. The retry now waits until the helper answers (docs/CI.md, fifth rule).
- `ci` on `main` of 29 Dec (52446285833, on 9cb3687d, with #194): red in `android (corrections)`: after a saved correction the chart showed 38, but the point was not spoken as "corrected" for 30 s. The app asked the
  server a second time which values were corrected, and a read that failed counted as "none" (web and Android). The same symptom comes back in a test when that read fails; the log of that run cannot show that it did,
  so a failed flow now prints the spoken words too. Fixed with #195: the mark follows the save itself, failed reads are tried again,
  and while the new number is read, or cannot be read, the screen says so in place of the old number (chart, Trends list and a report's list, web and Android).
- Nightly `ci` of 29 Dec (52430362071, on 8082a9d0): red in two jobs, neither from the app's own code. `security`: two high advisories for `node-forge` 1.4.5 (GHSA-9qhm-wq3j-j774,
  GHSA-q5xr-2c22-5qfr), which comes only with Expo's command-line tool; fixed by moving the lockfile to 1.5.0. `android (check-notices)`: the download of the emulator's system image arrived damaged, so no flow of
  that part started; the download now has one counted retry. The full run on the same commit the day before (52238244247) was green.
- 29 Dec: #194 (`node-forge` 1.5.0, one counted retry for the emulator's image) and #195 ("Corrected" stays with the new number, and an old number is never shown as the result), #196 (one more test for it, the local function cache).
- 28 Dec: #190 (the web tests wait until a chosen person is saved), #192 (12 package updates) and #193 (the licence check had looked at an empty list; it now reads 490 packages, all allowed, one reviewed exception).
- Nightly `ci` of 27 Dec (52182688205, on db735837): green, 39 jobs and 3 skipped.
- Nightly `ci` of 26 Dec (52018224011): red in `db`: two tests (065, 086) used made-up invites with a fixed expiry date. Fixed with #188: they now expire 7 days from the run. With all dates moved by 40 days
  and by a year, one more was found (068, from 1 June 2027) and fixed.
- Nightly `ci` of 25 Dec (51862676138): red in `android (core)`; the check of a saved download cut off `unzip`. Fixed with #187; the full run on `main` after it (51894756778, 4753fe4e) was green.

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
