# STORY-112: The release builds carry the settings the app needs, and the administrator can remove a record on request

- **Role:** the owner who presses "Run workflow"; a parent who installs the result and taps "Continue with Google".
- **Goal:** the released app and web site have every setting they need, and a release that lacks one stops with a clear message.
- **Reason:** read in the code on 23 Dec 2026: `release.yml` does not pass the Google client ID, and the Android sign-in module refuses to start without it (`apps/mobile/modules/fhr-google-signin/index.ts`), so nobody could sign in to the released APK. RELEASE_GATES.md says that the workflow sets `FHR_RELEASE_GATES=1`; it does not, so gate G25 would be skipped. AC7: in v1 nobody can delete one report or one result in the app (OD-039), and the privacy text says that the administrator does it on request.
- **Linked:** REQ-036, REQ-033; G9, G17, G25; OD-029, OD-039; STORY-113 AC14, STORY-114 AC1, AC11 and AC15 (the lines in the app that send people to the administrator), STORY-089 AC1, STORY-085, STORY-091 AC9, STORY-109, STORY-111 AC7.
- **Slice:** 10 (release), proposed; the team lead places it. AC1 to AC6 need nothing and can start now; AC7 needs the v1 part of STORY-113 and is owned by the devops-engineer. **Release:** v1.
- **Size:** two PRs: `release.yml`, `deploy-web.yml`, the artefact check and their tests; then AC7.

## Acceptance criteria
AC1 to AC6 are checked by `ops/test/STORY-112.release-settings.test.ts` (unit, reads the workflow files and runs the check script on small made-up build folders).
1. **Google sign-in on Android. Given** `release.yml`, **then** the project-generation step and the Gradle step both get `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` from the repository variable `GOOGLE_WEB_CLIENT_ID`, the one the web deploy already uses.
2. **Contact. Given** `release.yml` and `deploy-web.yml`, **then** they pass the contact name and email of STORY-109 to the build.
3. **Missing settings. Given** any required value is empty, **when** either workflow runs, **then** it stops before building and names every missing variable. It prints no value.
4. **Proof in the APK. Given** the built release APK, **when** the artefact check runs, **then** it fails unless the app's code holds the configured Google client ID, and fails if it holds the CI stand-in client.
5. **Release gates run. Given** a release run, **then** the consent-text checks run with `FHR_RELEASE_GATES=1` before anything is signed. A failed **or skipped** check stops the release.
6. **Pull requests are unchanged. Given** a pull request, **then** the release-only checks are still shown as skipped, and no pull request needs an owner setting.
7. **Removal on request (v1; team lead, 23 Dec 2026). Given** `docs/ops/REMOVE_ON_REQUEST.md`, **when** the administrator follows it for one report, or for one result, of a made-up family, **then:**
   - for a report: its row, pages and stored file are gone. Its results are gone too, or stay marked "Source deleted", as the person asked;
   - for a result: it is in no chart, list, summary or download, and its report and the other results stay;
   - the old and new content and the reasons in the history entries about what was removed are erased (STORY-113 AC14);
   - no other record of that person or of anybody else has changed;
   - everything, the file included, is gone by day 30 after the request, also when the work starts late. The normal 30 days in Trash are too long for that.

   The page also says: who may ask, how to check that it is them, and that the result is looked up without copying it anywhere (compliance's part 0); what the private note of a request holds (dates and record ids, no health data, never in this repository); and that the steps are repeated after restoring a backup from before the removal.
   *(integration, on the local stack: `ops/test/STORY-112.remove-on-request.int.test.ts` runs the commands of the page; unit: `ops/test/STORY-112.remove-on-request-page.test.ts` checks that the page has these parts)*. **Rehearsal:** done once by following the page on made-up data; the PR shows the date and the output.

## Edge cases
- Empty: a value that is only spaces counts as missing.
- Error: AC3 to AC5; no draft release is created.
- AC7: an id that does not exist, or that belongs to another person than the one named, changes nothing and says so. A step that failed can be run again. The commands print ids and counts, never a value, name or reason.
- Offline, permissions, older user, doctor: not applicable; only the owner can start and approve a release, and only the administrator can do AC7.
- Expected today: a release run stops at AC5, because two consent texts still have unfilled places (STORY-091 AC9) and STATUS.md has no "done" lines for STORY-087 and STORY-088 (G25). That is correct.

## Out of scope
Starting a release from a tag, and restating gates G14 to G16 (open with the qa-lead); the update check and the CI-key APK (STORY-089); creating the variables (owner); real Google sign-in on the APK (G17, by hand); deleting in the app (STORY-081, 115, v1.1); the words of the privacy text (compliance).

## Question for the team lead
- **RS-Q1 Do the consent gates also stop a production web deploy?** RELEASE_GATES.md speaks only of the release, but the web site shows the same consent texts to real people. A) release only. B) the production web deploy too. Recommendation: B. AC5 covers A.
