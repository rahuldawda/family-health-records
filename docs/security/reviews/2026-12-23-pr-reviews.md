# Security reviews of 23 Dec 2026

Reviewer: security-engineer. One row per reviewed commit, then what is still to do. A verdict is for the named commit only; a later commit needs a new look.
"Run" means tested by the reviewer in a throwaway setup with synthetic data. No review here used a phone, an emulator or the hosted project.
The repository is public, so open findings are described only as far as the fix needs.

## Verdicts

| Change | Commit | Verdict |
| --- | --- | --- |
| #105 trends (S5-B7) | `fa0db847` | Approved |
| #113 reports list and report page (S5-B9) | `13fedaaa` | Approved, M1 before a release to the family |
| Web "Download file", for #113 | `dd70428b`, `c601c9f0`, then `599e0606` | Approved, no open point (W1 to W3 are closed). Closes M1 of #113. The branch now carries #121 and design changes, see the merge order |
| #114 health summary on Home (S5-B8) | `7f998487`, then `4bf41ffc` (on #155), `5d4f405f` and `2ee84b2e` | Approved, H1 is closed, H2 is closed in `71e1e5b7`. `7f998487` was the first PR-stage security review on record for #114 |
| App batch of 24 Dec (#114, delete buttons, sheet scroll, newer emergency card, STORY-114 AC15) | `b393bcc2` | Approved, no open point |
| #114, a refused session removes the summary (web) | `12aeb02a` | Approved, no open point |
| #119 publishing the consent texts | `98f4c768` | Approved, M2 before the first production deploy |
| #120 auto-accept floors | `27f2d08a` | Approved for that commit, but see C1 |
| #121 duplicate check (S5-A9) | `d88756b2` | Approved |
| #120 and #121, merge of main | `3f9babea` | `post()` in `family-api.ts` only: right |
| #120, automatic acceptance stays off | `39a82cc1` | Approved. Closes C1 for #125, with the merge order below |
| #125 values to check (S5-A11) | `b60dcc08` | **Changes required: C1.** Closed once `39a82cc1` is on main first |
| #125, leaving a review stops its work | `26e4892e`, then `ea401793` | Approved, no open point |
| #125, the printed number against the printed range | `4ebe368d`, then `d9797e19` | Approved, no open point |
| STORY-051 emergency card, one person's typing never reaches another (web) | `8d828799`, then `bc0b6957` | Approved. Closes P1 and W2; its browser test must be green first |
| Late answers on Android | `0e5c3007` | Approved. Closes P3 and P4 |
| The same branch, drafts shared with the web | `f360816e`, then `cb468275` | Approved. Closes A1. Its Android flows must be green first |
| Saved emergency card stays when the server fails | `698c0936`, then `6867495b` | Approved, no open point. A refused session (401, 403) shows no card |
| #155 combined app update | `02401df3`, `867e5082` (with #125), then `b1f75521` | Approved: every part and the merges. CQ1 and S1 are closed |
| STORY-098 deletions replayed after a restore; markers for removed profiles and under-18 refusals (PR #158) | `08f10328`, `09e57fce`, then `1d9ec46d` | Approved, R1 to R7 are closed. R8 is closed in `820758bb` |
| STORY-001 duplicate check quotes no hash; STORY-098 restore checks before it saves (`fix/story-098-leftovers`) | `820758bb` | Approved, no finding. `amend-001-find-duplicates-text.mjs` must be applied first, or two database test files are red. No CI run was found for this commit |
| Emergency card: a kept draft never writes over a newer card | `bc7373fa`, then `12c58131` | Approved, no open point. The draft is carried over to the newer card, the contact as one unit, and a save changes only the version that was shown. A rule of the app, not of the server |
| Emergency card: way out of the form, "Undo" after Cancel or "Delete what I typed" | `8af67977`, then `7ef590f5` | Approved, U2 is closed in `ac103f56`. The dropped draft is kept in memory only, one at a time, and every save still checks the version. No CI run was found for either commit |
| Signed results ("<50") listed and counted on Trends and Home; ranges printed in words (STORY-026, 028, 074, 108) | `2a522bb6` | Approved, SV1 below is Low. Reviewed on top of `94d2346a`. No CI run was found for this commit |
| The same branch, a range that goes on to a second line | `02bd90c4` | Approved, no new finding. Only the parser was read. The change only takes limits away, so it can hide a flag but not make one. SV1 stays open, Low |
| STORY-014 a corrected number clears the printed flag | `eea8fb02`, then `4deefe51` | Approved, F1 is closed. Its CI must run first: none was found for this commit |
| Removal on request, `docs/ops/REMOVAL.md` | `59d88f60`, then `2345e3c7` | Approved, RM1 to RM4 are closed. Not yet run on the hosted project |
| Overflow store: lifecycle rule in the guides, daily check of hidden versions and of public access; with the removal guide | `b53bd037`, then `fa761a01` | Approved, HV1 and HV2 are closed. Its CI must run first: none was found for this commit |
| STORY-113 and STORY-114 v1, corrections with a reason (server) | `10cc3983`, then `a7892572` | Approved. CH1 and CH2 are closed, CH3 is closed in the documents and its hosted checks stay open for the family release. Not ready to merge: see the state below |
| STORY-114 v1, correct a value (web and shared code) | `2c6ffb96` | Approved for security. CV1 (Medium, a function fault) should be fixed before the family uses it; CV2 at the merge with `main`. No CI run was found for this commit |
| ADR-012 change history (design) | `90b5cad4`, then `b3298526` | The build may start, with the five conditions below. Signed-in users may keep their UPDATE grant in v1 |
| #136 start without an answering network | `98a7ff03` | Approved after one fix (first look at `e784c0d8`) |
| #144 unitless markers | `b94d69f9` | Approved |
| #145 Android flows checkout | `f1fec152` | Approved |
| S5-A12 saving read values | `edd70b2e`, `437fbfc6`, `f1834807`, `09d5b255`, then `bf56bbe7` | Approved with automatic acceptance **off on the server**; the device switch is on since `f1834807`. Merge STORY-110 first, see V1. Conditions before the server switch goes on, see the decision note |
| STORY-051 emergency card with an expired session | `47ed548d` | Approved. The owner decides how long saved cards stay readable offline |
| STORY-058 people after an offline start | `d3f4a1df`, `1f49c7c1`, then `9d025904` | Approved, no open point |
| STORY-058 "Everyone" leaves out unconfirmed people, on #113 | `52275813` | Approved, two Low points below |
| STORY-067 lost invite link | `5e5c8a69` | Approved |
| STORY-067 lost join answer | `541a5f37` | Approved |
| STORY-067 paste the whole message | `9ffb452e` | Approved |
| Auth outage answers 503 | `75a0fbbb` | Approved |
| Request time limits | `f5b663bf`, then `6fb95c62` | Approved. The three Low points of the first look are fixed |
| Token refresh limit, sign-out capped at 10 s on the web | `a33df297`, then `ec9c6340` | Approved, no open point. The merge with #113 loses nothing |
| Writes whose answer is lost | `bef914a2`, `47c6dd9a`, `6890ef5a`, `a5d2a74a`, then `111b0f93` | Approved. LA1 is closed, Low points below. The last head also holds main and the web "Download file" work; what was sent can no longer be changed on the check screen while its answer is unknown |
| STORY-087 export on Android | `36740dde`, `a16483b0`, `f689e732`, `7344bc06`, then `dafd624c` | Approved. The export code itself did not change since `f689e732`. One Low point below |
| STORY-109 privacy contact, on #119 | `fd942e26`, then `888fe7af` | Approved, no open point. A production build refuses a missing, malformed or made-up contact and never prints it |
| CI: release build settings | `3160144d` | Approved |
| CI: nightly flake ledger | `094c4a40` | Approved |
| CI: Android flows in parallel (#149) | `9e4fec07`, then `958ef3a7` | Approved, one Low point below. No live run of the parts was seen |
| CI: own package id for the test build | `63ccaca1` | Approved |
| CI: text gates on the web deploy | `c8febdc8` | Approved |
| CI: sign-off gates for the consent texts | `2b5dff8d`, then `41b72723` | Approved, no open point |
| #119, merges of main | `64332c3f` | Approved. All gates are still there; the release runs the text, sign-off and install guide tests |
| Consent records go with the person, on #119 | `7185e8f5` | Approved |
| The same branch, fix for CR1 | `ec7af463` | Approved, no open point |
| STORY-110 agree again, server part | `475c5cee`, then `994360be` | Approved. T1 and T2 are fixed: with its two amendments applied, all 3758 database tests pass on an empty database |
| STORY-110 agree again, server and apps | `d7fe6c49` | Approved, A1 to A3 below are Low. It is not ready to merge: see "STORY-110, before the merge" |
| STORY-110 agree again, final head | `f133352d`, then `c29cf967` | Approved. A1 to A3 are fixed. 30 affected database test files pass on an empty database (1065 tests, run on `f133352d`; `c29cf967` changes only the Android app and one test). No CI run was found for this commit: merge only when CI is green |
| STORY-112 a release or deployment that lacks a setting stops | `71845b8a` | Approved, no open point |
| CI: fewer queued jobs | `bdcac1f4`, `0574128f`, `0fafff5e` | Approved. The Low point is closed in `0fafff5e`: the release check judges only the newest full run of the commit. No live run was seen |
| First real backup and restore test | `800287ff`, `def7c00c` | Approved. The Low point is closed in `def7c00c`: the two sign-in tables are compared too. Its two amendments are applied together |
| STORY-089 update check, Android | `26bd1f8b`, `1fdef130`, then `0e4c538f` | Approved. U1 is closed in #155. The points on the redirect, the file name and "once a day" are closed in `1fdef130`; two Low texts below. The Kotlin module was not compiled yet |
| CI batch (#153, nightly CI, fewer queued jobs, backup, Android flows, local upload limit) | `bd19a5d7` | Approved. The one conflict in `ci.yml` keeps every test of both sides. `ci.yml` and `android-flows.yml` use no secret; every job names its own minimal permissions |
| STORY-101 dates that arrive late | `62b581e4` | Approved, better than main, but it closes only the first of two answers: P2 below |
| Combined app batch (export on Android, writes whose answer is lost, STORY-067, STORY-101, person button) | `f643791d` | Approved. Closes P2. P1, P3 and P4 are not in it |
| ADR-012, change history with reasons (design only) | `e78f0fec` | Direction approved. H1 to H3 must be in the design before the build |
| S5-B10 web, a report's values, the page view and "See on report" | `0463c0af`, then `912867fb` | Approved, SR1 to SR3 are closed. SR4 stays open: two faults in the new browser test, below. No CI run was found for this commit |
| S5-B10 Android, the same three | `97bd3868`, `fbc4ac59`, then `19117c69` (joined with STORY-110) | Approved, SA1 and SA2 are closed. In `19117c69` the page view opens only behind the agree-again step and closes with it, the lock and sign-out. Read in the code; the window over the chart was not tried on a phone. No CI run was found for this commit |
| Layout C, colours and mode (C1, C2): native module, start-up plugin, web start-up script | `4f9bc622` | Approved for these parts, LC1 and LC2 below are Low. Read in the code; the Kotlin code was not compiled. No CI run was found for this commit |
| STORY-110 with main and four approved branches, `App.tsx` only | `d2349114` | Approved. The page view and the new Home reads come after the "agree again" step on both apps. No CI run was found for this commit |
| STORY-114 Android, correcting a charted value, with See on report and STORY-113 | `9cc44556`, then `fa7d74ff` | Approved, CA1 and CA3 are closed, CA2 is open (Low). The window over the chart was not tried on a phone. No CI run was found for this commit |
| STORY-112 removal on request | `2fe6ca27`, then `34d5b78a` | Approved, RQ1 and RQ2 are closed. Merge after STORY-113: the migration is `20261222109000`. No CI run was found for this commit |
| STORY-067 verified App Link, prepared and off | `f0f77c7c`, then `8bdc1d80` | Approved, AL1 and AL2 are closed |

## To do

### Before a merge
- **C1, Medium (#120, #125, S5-A12).** The team lead decided on 23 Dec 2026 that automatic acceptance of read values ships switched off, on the device and on the server. Migration
  `20261222080000_slice5_auto_accept_on.sql` used to switch it on, and a merge to main applies it to the hosted project. An applied migration never runs again, so a later edit changes nothing there.
  Fixed in `39a82cc1`: the migration adds only the server's checks. Order: that commit goes into #120, #120 merges first, then #125 takes main in. The older line is still on the branches of #125 and
  S5-A12 until they do; the database test that expects "off" turns their CI red if it survives. Details: "Decision note: automatic acceptance is off".
- **L1, Low (request time limits), fixed in `6fb95c62`.** `loadGroupState` in `packages/core/src/family-api.ts` must read the memberships first and the leave requests after them, not both at once. Otherwise an approved leave
  can be mistaken for a removal in a very short window.
- **S5-A12.** Three amendment scripts (`amend-a12-auto-accept-off.mjs`, `amend-a12-empty-read-sentence.mjs`, `amend-a12-not-read-sentence.mjs`) must be applied first. Without them the saved-screen tests of both apps are red,
  because they still expect automatic acceptance to be on.
- **G1, Medium (found with #149), fixed there.** Turborepo replayed the ops tests from its cache, so a check that reads the whole repository could stay green after a change elsewhere. Unit tests are no longer cached (`turbo.json`).
- **LA1, Medium (writes whose answer is lost, Android), fixed in `6890ef5a`.** "About you" must not send the save when the phone has no access token at that moment, for example after a token refresh that failed for lack of a connection
  (`saveAbout` in `apps/mobile/src/AppRoot.tsx`). The server refuses a request without a token, and the new rule reads that as "this account no longer exists" and signs the person out. No token is "no connection", as in the web app
  and in `syncGroup`. Add the check there and in `saveAboutReadBack` (`write-outcome.ts`), each with a test.
- **Writes whose answer is lost.** `amend-006-first-complete-unsure.mjs` must be applied; one protected test is red without it.
- **STORY-087 contains "writes whose answer is lost"** since `f689e732`; the one conflict between them is solved right (both notes over Home are kept).
- **Web "Download file": #121 merges first.** Since `599e0606` this branch contains #121 with its migration `20261222075000`, S5-A8 and design changes for the charts, so merging it earlier would release those too. The migration is the
  approved one, byte for byte.
- **V1, solved.** S5-A12 used the same migration version as the consent records; `feat/s5-a12-save-values` now has `20261222098000`. Merge in the order of the numbers: #119, consent records with CR1, then STORY-110 (`20261222106100` to `106300`), S5-A12 (now `20261222107000`), STORY-113 (`20261222108000`).
  Another order needs new numbers, because the deploy refuses a migration older than the newest one on main.
- **T1 (STORY-110), test fault, fixed in `994360be`.** `STORY-110_join_current_text.test.sql` stops before its first check: `pg_temp.join_with` is created before `pg_temp.err`, which it uses. Swap the two. Run with that change: 9 of 9 pass.
- **T2 (STORY-110), test fault, fixed in `994360be`.** With `amend-110-join-current-text.mjs` applied, `STORY-091_consent_record.test.sql` fails: the first person joins with a text that the amendment has just made an older one. Make each pair of texts the current one
  before the join that uses it. This is a change to a protected test, so it needs the qa-lead.
- **STORY-110, both parts together.** The server refuses "Undo withdrawal" from an app that does not send the text version. The app part must merge right after the server part.
- **STORY-110, before the merge.** (1) #158 first: its migration number is lower, and a lower number that arrives after a higher one stops the deployment (from the workflow's command, not tried). (2) `amend-110-join-current-text.mjs` is not applied, and it stops at `e2e/support/seed.ts`, which another amendment has already changed; until then ten database test files fail. (3) The STORY-098 database test of the claims calls the undo function without the text version: three checks fail, and "a claim is final" passes for the wrong reason. Run with the text version on the combined database, both rules hold: an undone withdrawal is never claimed, and a claim cannot be undone. **On `f133352d` all three are done:** #158 is on `main`, both amendments are applied, and the claims test names the text version, so "a claim is final" is refused by the claim itself again.
- **A1, Low (STORY-110, Android).** An invite link opened while the agree-again screen shows leads to "already a member", and "Back" there goes to Home, not back to that screen (`apps/mobile/src/AppRoot.tsx`, `InviteProblemScreen`). The next start asks again. Use `fromCard()` there. Read in the code, not tried on a phone. **Fixed in `83599ff6`.**
- **A2, Low (STORY-110).** `showAgreeAgain` does not check after its reads that the same person is still signed in (web: not at all; Android: only that somebody is). Keep the check object of the start and compare it before the screen is set. **Fixed on the web in `83599ff6` and on Android in `c29cf967`.**
- **A3, Low (STORY-110, Android).** `deletedHere` leaves the agree-again state of the deleted account in memory until the next sign-in. Clear it there, as `signOut` does. **Fixed in `83599ff6`.**
- **STORY-109.** #119 merges first, and the E2E build step of `ci.yml` needs the two made-up contact values, or its browser tests fail.

### STORY-098 replay
- **R1 (Medium), R2 and R3 (Low), fixed in `09e57fce`.** A database elsewhere needs `sslmode=verify-full`; `cancel_my_deletion` closes 30 seconds before day 7; an empty host is refused; the guide says which copies are too old, what a restore undoes and that nothing closes the app by itself.
- **R4, Medium, fixed in `1d9ec46d`.** A restore also brings back what people had taken back. A deletion that was cancelled after the copy was made is open again, and the deletion job, which the guide tells to run before reopening, then deletes the account and its files for good.
  Shown on a local database: the replay says `PASS` and the account is due. The same holds for an undone withdrawal and for a report taken out of the Trash. An upload that was under way when the copy was made can be removed as unfinished.
  Fix: the replay prints `NOTE decided_without_marker` when the restored database holds an open deletion request, or a withdrawn profile without a claim, that has no marker; and the guide says to settle each one, and the Trash, with the owner before `purge.yml` runs at all.
- **R5, Low, fixed in `1d9ec46d`.** Step 1 disables `purge.yml`, and step 6 asks to run it. GitHub does not run a disabled workflow by hand (not tried here): say to enable it first, and only after the check of R4.
- **R6, Low, fixed in `1d9ec46d`.** `docs/compliance/DATA_INVENTORY.md` (row 30) and `docs/OWNER_SETUP.md` know only the account marker. Add `profile-<id>` and `refused-<id>`; the second says that an account was refused as under 18. Without the three marker secrets an under-18 answer now ends in an error and waits for the nightly job.
- **R7, Low, fixed in `1d9ec46d`.** The script does not refuse a copy older than its markers: stop when the date in `RESTORE_DUMP_KEY` is more than 30 days ago.
- **R8, Low, fixed in `820758bb`:** the list is read inside the same transaction, before the save. Was: The list of decided deletions without a marker is read after the replay is saved. If that read fails, the script says `database_failed` and the guide says that nothing was changed, which is then not so. Running it again is safe. Read the list before the save, or say "run it again".
- **Accepted.** The marker key (`writeFiles`, that prefix only) and the backup key (the whole bucket) can both write under `tombstones/`, so whoever holds one could add a marker. Before a replay, look in the Backblaze console whether the number of markers is plausible.

### Removal on request
- **RM1 (Medium), RM2 to RM4 (Low), fixed in `2345e3c7`.** Each block names the report or value and the person's profile, and stops without a change unless they match (B also the number of values). A report already in the Trash is refused, C also empties the date of the test, and the guide says never to edit a block or copy an error message.
- Emptying a value is enough for v1. With STORY-113 the server-only `erase_reading` is no longer optional: see CH1.

### Overflow store, before the first family report
- **OV1, Medium, fixed in the guides of `b53bd037`; the owner still has to set the rule.** The purge jobs delete a file by name, and Backblaze then only hides it (read as search summaries, the pages could not be opened). The guides ask for "Keep only the last version of the file" on `documents-overflow`.
- **HV1, Medium, fixed in `fa761a01`.** A hidden version whose hiding time is not known (no delete marker, a marker without a time, or one of the same second as the upload) now warns. How Backblaze lists hidden files has still not been seen on a live bucket: look at the first real run.
- **HV2, Medium, fixed in `fa761a01`.** `documents-overflow` and `db-backups` are checked for public access every day without any R2 key. A listing that fails, a missing key or half-set R2 settings make the run red; storage sizes and R2 left out show a warning. R2 itself is not checked by a job: look at its public access setting by hand before the release.

### Emergency card on the web, before the family release
- **W2, Medium, older than this fix, fixed in `bc0b6957`.** With the form open and nothing typed yet, a lost connection and a failed new read leave the form empty, and saving would replace the real card of the same person. Keep the card the form was opened with,
  as Android does (`apps/web/src/emergency/EmergencyFlow.tsx`).

### Emergency card on Android
- **A1, Medium, fixed in `cb468275`.** "Edit card" is offered on the copy saved on the phone, while the server has not answered yet or without a connection. The form keeps that copy, so saving replaces a newer card of the same person. Offer Edit only on a card
  the server has just sent (`apps/mobile/src/emergency/EmergencyFlow.tsx`, `asSaved` and `fallBack`: `canEdit: false`), with a test for each case.

### Conditions for building ADR-012 (read at `90b5cad4`; H1 to H3 below are in the design)
1. Take the UPDATE grant on the whole table away from the service role and give back single columns; taking away single columns alone does nothing.
2. `verification_status` is still needed for confirming: a function for that too, or the guard refuses a direct change of a chart value to `rejected` without a reason. Test it.
3. `details_checked_at` is set by the server only, never goes back to null, and is filled for all existing reports.
4. No conversion or constraint may quote a value; test errors and the local log with a marker text and a no-break space.
5. The hosted checks (pg_graphql, log settings) before the release; security reviews the migration before it merges.

Read again at `b3298526`: the five conditions stand. Single and bulk PATCH, upsert and GraphQL changes all pass the BEFORE UPDATE row trigger, and signed-in users have no DELETE on these tables and no way to set the reason themselves, so the
guard is enough for them. Tests to add: a bulk PATCH, an upsert on the same id, and in one transaction, after the function, a direct change of the same row and of a second row. All are refused.

**State at `10cc3983`** (`20261222108000_change_history.sql`, read in full and run together with #158 on a local database):

| Condition | State |
| --- | --- |
| 1 grants of the service role | Met |
| 2 no rejecting of a chart value without a reason | Met. A direct change is refused, also of the same or another value in one transaction after the function. The author's tests also cover a bulk change and an upsert |
| 3 `details_checked_at` | Met |
| 4 no message quotes a value | Met for the function and its guards, also with a no-break space and a number too large. Left: a normalised value that is not a number is refused by the database's own conversion, which quotes it. The apps must send a JSON number |
| 5 hosted checks | **Open**, see CH3 |

### STORY-113 at `a7892572`
- **CH1 and CH2, closed.** `erase_reading` and `erase_report_readings` can be called with the server's rights only; the shared part can't be called at all. Run on a local database with marked made-up data: after one call no table holds the old value, the printed line or the reason, `anon` and
  `authenticated` are refused, the emptied value can't be corrected back, and ids that don't belong together change nothing. It also works after the purge.
- **CH3.** The steps are in `docs/OWNER_SETUP.md` 4a and the inventory row is as built. The checks on the hosted project itself are **not done**: before the family release.
- **Before the merge.** (1) #158 first, or with it. (2) Database tests: 111 of 112 files green. The red one, `STORY-098_deletion_claims` (5, 6, 12), calls the undo without the text version; with it all 25 pass, so only the test is old. It needs its amendment. (3) `docs/compliance/DATA_INVENTORY.md` conflicts
  with main: row 31 from this branch, rows 30 and 32 from main (corrected: row 30 on main is newer). (4) A CI run: none was found.

### STORY-114 web

- **CV1, Medium, function, not a leak, closed in `97d00771`.** The database refuses a converted number with more than six decimals; the apps round to 12 digits, not to six decimals. Creatinine and uric acid in µmol/L then cannot be saved, and the person is told that the number is wrong. The same line is in the check of new values, already on `main` (`packages/core/src/corrections/check.ts`, `packages/core/src/review/answer.ts`). Round to six decimals in one shared function and test every test and unit.
- **CV2, Low, at the merge.** `main` already shows the line "who can remove this report", with its own `mayChange` and `contactName`. The branch adds the line again. Keep one. Six files conflict, so the merged head needs a short second look.
- **CV3, Low.** An expired session (401) is shown as "you may not change this any more". Say so only for the server's own `not_allowed`.

### S5-B10 Android

- **SA1, Low, closed in `fbc4ac59`** (30 seconds, and the native call stops when the page is left). Drawing a page has no time limit in the app (`apps/mobile/src/review/pictures.ts`, `page()`); the native call gives up only after 10 minutes, and later pages wait for it. Uploads already have a limit. Give the drawing one too, and stop the native call when it passes or when the page is left.
- **SA2, Low, closed in `fbc4ac59`** ("Try again" makes a new one). When the session cannot be read, the held file is dropped, which is right, but the visit stays closed: "Try again" keeps failing until the person leaves the report (`apps/mobile/src/reports/ReportPageHost.tsx`). Make a new `createPictures` for the next try.
- **To check on the emulator.** With the page open over a chart and over a report, the window list must show the secure flag on both windows. In the code of React Native 0.88.2 the window copies the flag from the app window when it opens.

### STORY-114 Android

- **CA1, Low, closed in `5fdb3a7a`.** Row 30 of `docs/compliance/DATA_INVENTORY.md` (deletion markers) went back to an older text in this branch. Take the row from main.
- **CA2, Low.** The correction sheet takes the secure flag from the window under it (read in React Native 0.88.2). The emulator check covers the page view, not this sheet: open the sheet in a flow and run `assert-secure-windows.sh 2`.
- **CA3, Low, closed in `021a2338`** (a 401 now says that nothing was changed, and the buttons stay). CV3 applies here too: after an expired session the "Correct" buttons go away until the screen is opened again.
- **Accepted.** When the check for "agree again" fails at the start and answers later, the step waits for Home, as STORY-110 AC1 asks. Reports, trends and a correction stay possible until then. The person sees nothing beyond their rights, the server checks each write, and a withdrawn consent is handled by the server.

### STORY-112 removal on request

- **RQ1, Medium, closed in `34d5b78a`.** Blocks A and B on a report that is already in the Trash write a false "restore" entry in Activity and take the "source deleted" label off the kept values until the purge. The trigger `documents_trash_effects` (`20261221126000_slice4_trash_purge.sql`) treats a new time in the Trash as a restore.
  Shown on a throwaway database. Fix: a new migration in which the trigger runs only when the report goes into or out of the Trash; with it the entry is gone and 9 test files (245 tests) pass.
- **RQ2, Low, closed in `34d5b78a`.** The download leaves out rejected rows with an empty `raw_text`, but a signed-in writer may store such a row too. Require value, marker and date to be empty as well (`packages/core/src/export/index.ts`).

### STORY-067 verified App Link, before it is switched on

- **AL1, Low, closed in `8bdc1d80`.** Compare `ANDROID_APP_LINK_CERT_SHA256` with the certificate of the signed APK in `release.yml` and fail when they differ.
- **AL2, Low, closed in `8bdc1d80`.** Refuse a host with `*` in `apps/mobile/app-link.ts`.

### Layout C, colours and mode

Read at `4f9bc622`. The choice is two fixed words in the app's own preferences file or under one browser key; it holds no account, person or health data, is not sent or logged, and stays after sign-out on purpose. Anything else found there
is read as the default. The phone's file is left out of backup and device transfer by the existing rules. The module asks for no permission and exports nothing. The web script is a file of our own, so the content security policy is unchanged.
The test-only text `appearance-state` is written only in the test build, and the release scan fails when it finds the word.

- **LC1, Low.** The choice that stays after sign-out is not in the list of what the apps keep on a device. Add colours and mode (`fhr.appearance` on the web, `fhr_appearance` on Android) to row 19 of `docs/compliance/DATA_INVENTORY.md`. The notice needs no change: it promises to wipe records and cards, not settings.
- **LC2, Low.** The Kotlin module and the lines the plugin adds to `MainActivity.kt` run before anything else at start and were never compiled. A green Android build and one cold start on Android 12 or newer are needed before the merge.

### S5-B10 web
- **SR1, Low, fixed in `e61a10ec`, before the merge** (plan R4.3). `apps/web/src/reports/ReportPageHost.tsx`: a page number past the end is not checked. The file is asked for and the last page is shown under the wrong number. Fix: when the report is read and the number is above its page count, show "not available" and ask for no
  file. Test: page 9999 of 3 makes no `sign-download` and shows no picture.
- **SR2, Low, fixed in `e61a10ec`, before the merge** (plan R3.1). The held file is dropped on leaving and on "Sign out", but not when the session is refused or ended in another tab: the app then stays on the screen, and other pages of that report can still be opened from memory. Fix: `apps/web/src/main.tsx`, `wipeCache`, also calls
  `endReportVisit()`; and `ReportPageHost` asks for the token before each page and, with none, ends the visit and shows the error. Test both.
- **SR3, Low, fixed in `e61a10ec`, can follow.** `apps/web/src/App.tsx`, the effect with no dependency list: when the app draws again while the page lies over a chart (for example the connection drops), the held file goes and the next page makes a second link and a second "viewed" entry. Read in the code, not run. It fails to the safe side.
- **SR4, Low, before CI can be green.** `e2e/web/STORY-015-report-page-privacy.spec.ts` is there, with two faults. (1) `/page/0` is not a page address: the app shows Home, and the test waits for "not available". (2) The prepared PDF is offered at an address our storage does not use (`/object/sign/`), so it is never opened and the test proves nothing. Match `X-Amz-Signature=`, also in the list of words looked for, and check that the prepared file was served once.
- Run in Chromium on the production build with a stand-in server: one link and one download for a visit; address and history hold ids and a page number only; the tab title says "Page 3 of 3"; the signed link is nowhere in the page; session storage, cookies, history and the names of the other stores hold no link, name or value; no address asked of our server holds a name or value; no console line and no policy
  violation. A PDF with an open action and links opens nothing. Another family's id, an id that is not one, a report of an unknown version: no link is asked for. The role is not looked at in the app: the database decides who reads a value.

### STORY-113 and STORY-114 v1
- **CH1, Medium, before the family release, best in the same change.** The removal guide (`docs/ops/REMOVAL.md` in #157) works with the server's rights, and this migration takes away the rights its blocks B and C need. Both were run: permission denied. Block A still works. In v1 this guide is
  the only way to remove a wrong value. Fix: `erase_reading(value id, person id, code)` and `erase_report_readings(report id, person id, code)`, service role only, which check that the ids belong together, empty or reject the value and erase its history, all in one
  transaction. B and C then call them; rehearse again. Do not give the grants back, and do not work as the database owner.
- **CH2, Medium, together with CH1.** After a report and its rejected values are purged, the old value and the typed reason stay in `change_history`. That is right for an ordinary purge and wrong for a removal on request. `erase_change_entry` takes one entry at a time, and ADR-012
  asks for a report id too. Every entry of the value must go, because the "after" of one is the "before" of the next. The guard compares `app.erasing` with one entry id, so set it for each entry. Test: afterwards no entry of that value or report holds content.
- **CH3, Low, before the family release.** `docs/OWNER_SETUP.md` has no step for the hosted project: only `public` is an exposed schema, pg_graphql is off, and statements and bound values are not written to the log. `config.toml` changes local stacks only. `docs/compliance/DATA_INVENTORY.md` needs
  the history as built, on main.
- **Tests, before the merge.** 12 older files change a confirmed value or a checked report directly, set a value back to `pending` in their setup, or list the old columns and grants, and expect what is now refused. They need amendments and the qa-lead; the new rule is right. `STORY-098_deletion_claims` needs the text version (known).
  `STORY-113_change_history` tests 66 and 70 correct value 2 a second time with version 0. `STORY-014_flag_cleared_on_correction` must keep proving that a corrected number clears the flag, now through the function.
- **Merge order.** #158 first. The one conflict is `OWN_CODES` in `backend/supabase/functions/_shared/errors.ts`: keep the words of both sides.
- **Accepted for v1.** A direct API call can still move a report to the Trash without a reason. Only people who may write for that person can do it, and it can be undone for 30 days. A reason made only of letters that show nothing (for example U+3164) is accepted: the entry still says who and when.
- Run: a deleted account leaves its entries about others without its name; entries about a deleted person go with the person; the table owner can't change or delete an entry; a viewer, and anyone asking about a person whose consent is withdrawn, gets the same answer as for a value that does not exist.

### Before ADR-012 is built
- **H1, High for this design.** The reason is a setting for the whole transaction, so it also counts for any other change in the same request. Shown on a local database with a made-up table: one request that calls the function for value 1 and
  changes value 2 directly is accepted, and value 2 is logged with the reason of value 1. The request used pg_graphql, which is off in our local image; whether it is on in the hosted project is not known. Do all of this: put the table,
  row id and action into the setting and compare them in the guard; clear it right after the UPDATE; read an empty text as "no reason" (it stays empty, not null, in a pooled session); take `graphql_public` out of `config.toml` and check that
  pg_graphql is off in the hosted project. Better still: when every change goes through the functions, take the UPDATE grants on these columns away from signed-in users, so the rule rests on the grants.
- **H2, Medium.** "Append-only" rests on grants alone. Add one trigger on `change_history` that allows only: the actor becoming null, the erase function, and a delete that comes from the profile. Revoke everything first, TRUNCATE included. The
  service role may also still change values and reports directly, with no history: take that grant away too (no function was found that needs it).
- **H3, Medium.** A deleted reading of a report that still exists is kept hidden without an end, although it can't be restored after 30 days. Remove it after 30 days as well, or tell people that it stays. `erase_change_entry` does not
  remove that hidden row or the copies in the backups; the ops step must say both, and take a report id, so a wrong report is one call and not one per value.
- Low: answer `not_allowed` for "does not exist" and "not yours" alike, and check the permission before the version. Raise `version` on every change of what the screen shows, also by the system. Say how the first check of a new report's
  details stays free of a reason, since a new date moves its points in the charts. The reason field and the delete-account page say that the family reads the reasons and that they stay, without the name.

### Before a release to the family
- **P1, High (web, emergency card; on main since STORY-051, found with STORY-101).** The edit form keeps its typing when the person changes: edit the card of A, press the browser's Back, open B. The form opens for B with what was typed
  for A, names nobody, and Save writes it to B's card (seen in Chromium with the real component and a made-up server). Give `EmergencyFlow` a `key` with the person's id in both places of `apps/web/src/App.tsx` (lines 395 and 399),
  use the edit state only for the person it was started for, and show the person's name on the form in both apps. Test: edit A, Back, open B: no form, no write.
- **P2, Medium (Android, STORY-101 withdraw consent), fixed in `6096179d`, in the batch `f643791d`.** Cancel works while the withdrawal is being saved. When that answer comes late, the screen of the next person says "done", with the first person's dates, although nothing was withdrawn
  for that person (`apps/mobile/src/FamilyFlow.tsx`, `onConfirm`). On the web only the closed dialog opens again. Use the answer only when the same person's dialog is still open and saving, always read the family again, and draw the
  screen only when `wd.of` is the person on screen.
- **P3, Medium (Android, emergency card).** Cancel works while a card is being saved. The late answer then leaves the card of B, throws away what was typed for B, and opens the card of A; a late failure is shown on B's form
  (`apps/mobile/src/emergency/EmergencyFlow.tsx`, `save`). Use the answer only when the form of that person is still open.
- **P4, Medium (Android, family screens).** The same pattern in `FamilyFlow.tsx`: undo of a withdrawal and adding a person (a late answer changes the screen or shows "nothing was saved" for someone else), and a new invite, whose link can
  appear while another invite is being filled in, on a screen that names neither person nor role.
- **W1, Medium (web "Download file"), fixed in `c601c9f0`.** Leaving the page or signing out must also stop a download that is still waiting for its link: make the `AbortController` before asking for the link and check it before the fetch
  (`apps/web/src/reports/ReportHost.tsx`), with a test for each case.
- **M1, Medium (#113), fixed in `dd70428b`.** "Open file" on the web saves the report on the computer, because the link sends it as a download (which is right). The page must say so, and say to delete the file on a shared computer;
  or the button stays hidden until the page view of S5-B10.
- **M2, Medium (#119), fixed in `2b5dff8d` and `41b72723`.** The release and production web gates checked placeholders, not sign-offs. They now need a line in `docs/compliance/consent-signoffs.txt`
  for every current version (run: refused with four of five, passes with five). A migration that publishes a text needs one too, and the publish script accepts only a state that is on main.

- **E1, Medium (STORY-087, Android), fixed in `a16483b0`.** When the unfinished file can't be deleted, the screen must say that part of it may still be in the chosen folder and ask the person to delete it (`export-sink.ts`, `ExportFlow.tsx`). The same after "Stop".
- **E2, Medium (STORY-087, Android), fixed in `a16483b0`.** "Stop" must also end an export that has not opened the folder picker yet: check it before and after the picker (`ExportFlow.tsx`).

- **CR1, Medium (found with the consent records), fixed in `ec7af463`.** When a caregiver had left before a handover, a refused under-18 sign-in deleted the managed person's profile and left the consent record behind, or failed if the
  profile had reports. The profile now goes back to the family in both cases.
- **U1, Medium (STORY-089).** The privacy policy must say that the Android app itself asks GitHub about new versions, also before sign-in, and that GitHub sees the phone's internet address. Today `policy.json` names GitHub only for
  our code, the tests and the backup. Compliance words it, and the text version changes with it.
- **Environment `production`.** Deploys run without an approval today. The owner sets a required reviewer **and** limits deployment branches to `main` before more secrets go in. The branch setting could not be read from here.

### Later, all Low
- **U2, Low (emergency card, both apps, `8af67977`), fixed in `ac103f56`.** When the server refuses the card (lost access, ended session) while "Undo" is still on screen, Undo opens the form again with the old text for up to 15 seconds, longer on the web while the pointer or focus is on it. Nothing can be saved. Call `forget()` where the card read answers `refused`
  (`EmergencyFlow.tsx` in both apps), with a test.
- **H1, Low (#114, web, Calm), fixed in `956a8f99`.** A session that ended elsewhere now removes the values from the screen.
- **H2, Low (#114, web), fixed in `71e1e5b7`.** While a finger or mouse button is down, new content on Home waits. A person who has lost access gets no rows, so the summary goes from values to "empty", and that waits too: if the release is never reported, the values stay until the next press ends or Home is left.
  In `mayWait` (`apps/web/src/home/SummarySlot.tsx`) let values wait only for values, with a test. A refused read, a sign-out and another person never wait.
- **F1, Medium (STORY-014), fixed in `4deefe51`.** A no-break space around a corrected number no longer gives an error that quotes the value. Tried with 23 kinds of Unicode space.
- **S1, Low (#155), fixed in `b1f75521`.** `endOffline` in `apps/mobile/src/AppRoot.tsx` now clears what was typed on an emergency card first, before it waits for a held answer.
- **CQ1, Low (two CodeQL alerts on #155), fixed in `ab202337`.** A slow pattern in `packages/core/src/api-fetch.ts` and the encoding of the contact address in `packages/core/src/privacy-contact.ts`.
- Late answers that change only a dialog or a notice, never a write: child approval (its actions in `approval-state.ts` carry no id), removing a member, leave requests and handing over the family (`FamilyFlow.tsx`, both apps). The report screen
  and Trends are safe: both number their requests and drop an answer for another report or person.
- #149: give the test build its own package id (`63ccaca1`).
- S5-A12: `STORY-108.server-off.int.test.ts` leaves pending rows out before it compares the chart with an empty list, so it would not notice a chart that returns them. Assert that none of the report's value ids is in the chart.
- S5-A12: the head comment of `20261222098000_slice5_a12_value_checks.sql` still says the device switch is off.
- Android: `withToken` in `FamilyFlow.tsx`, the emergency card save and the deletion request still send a request without a token. The server refuses it, and nobody is signed out or wiped. Better: treat no token as "no connection" there too.
- Upload: when the report is gone or may no longer be finished by this person (404 or 403), the page says "may not be saved yet" at every try. Give that its own ending, for example "Look in Reports" (`upload-job.ts`, `completeUpload`).
- STORY-087: a person who was removed from the family while an export ran, and whose half file could not be deleted, is told only after the next sign-in. Say it on the "removed" screen too (`ExportLeftoverNotice` in `AppRoot.tsx`).
- Adding a person: an id made by the app would keep a repeated request from adding the same person twice.
- #113: after Back from a report, read the list again quietly. A refused read, or an answer with no membership, must empty the list. Handle a blocked new tab.
- STORY-058: when "Everyone" leaves out people whose status could not be read, say so; today the list is shorter without a word.
- #113: draw the list only when it belongs to the person now chosen. After a change that arrives by itself, the old rows can stay for one frame (read in the code, not seen).
- Join: accept only our own error codes as a refusal; offer sign-out when a join was interrupted; the "already used" text should tell a person who has joined to sign in.
- Auth outage: a slightly shorter limit for the Auth check, and a test that no new function reads the token by itself.
- STORY-089: the words after "Download" ask the person to let the browser install apps. Say too that the switch can be turned off again afterwards, as the install guide does (`update.next`, design).
- STORY-089, install guide part 5: when the phone refuses the new version twice, stop and ask the person who invited you. Do not remove the app to make it fit.
- `check-build-values.test.mjs` should also hold the release to the install guide test.

## Decision note: automatic acceptance is off

Question: after #120 (with `39a82cc1`) and #125 are merged, and before S5-A12, can anything store a value as `auto_accepted` on the hosted project? No, as far as the code and a local database show.

- Checked on a trial merge of `39a82cc1` and `b60dcc08`. The merged migration is the one from `39a82cc1`; the stored switch is off after all migrations.
- App: neither app reads values from a report or inserts one yet. The only write is a person's answer, `confirmed` or `rejected`. There is no device switch yet; it comes with S5-A12 and must be off there.
- Database, run as a signed-in writer: an insert that passes every other check is stored as `pending`. No update or upsert ends as `auto_accepted`. Refused are the visitor role, a caller without an account,
  another origin, and turning the switch on. No database function inserts values or writes the switch.
- Edge Functions: none touches the table. The service role and the database owner can still change the switch by hand; that is the intended way to turn it off.
- Not verified: the hosted project itself. The migration was never on main, so the deploy workflow cannot have applied it.

## Decision note: S5-A12 with automatic acceptance off

Question: can a value read from a report be stored as accepted without a person at `437fbfc6`? No, as far as the code and a local database show.

- Device: `autoAcceptOn` is false in `thresholds.json`. Server: `app.settings.auto_accept_enabled` is false by default, after all migrations and the seed, and after the whole pgTAP suite (98 files, 3,865 tests, with the three
  amendments applied in a throwaway copy). No migration, seed, function or script leaves it on. Tests that need it on roll back or reset it, on local stacks only.
- Fixed since the first look for the layouts that were reported, each with tests: values from another kind of sample or another person's page, and earlier or control results, wait for a person; a name printed on two lines waits; only a lab report's values can be
  accepted; a value outside its possible range, or without one, waits; the server checks numbers, dates and text itself; an upload that was given up can't be finished.
- Not run: integration tests, browser and Android flows, a phone, the hosted project.

Before either switch is turned on, on top of section 6 of `docs/architecture/auto-accept-floors.md`: the team lead has a list of further report layouts that must also wait, each with a test; and a doctor has reviewed the possible ranges.

### Read again at `f1834807`: device switch on, server switch off (OD-036)

Can a value be stored as accepted or drawn in a chart without a person while the server switch is off? No, shown in a throwaway database with all migrations of this head:

- As a signed-in writer, with a row that passes every other check: an insert as `auto_accepted` is stored as `pending`; a single change, a bulk change and an upsert to `auto_accepted` are refused; the switch can't be read or changed. The
  chart returns nothing for that report. Control: a row stored as accepted by the database owner does appear, so the check can fail. All pgTAP tests pass (102 files, 3,916 tests).
- Only a caller without a signed-in person (service role, owner SQL) skips the check, and no function or script writes this status. Values accepted while the switch was on stay accepted when it goes off.
- Not run: integration tests, browser and Android flows, a phone, the hosted project.

The **server switch stays off** until all of this is done:

1. The further report layouts on the team lead's list wait for a person, each with a test. Better than adding words one by one: a page that names another sample, person or date anywhere waits as a whole.
2. Installed apps keep the rules they shipped with. So the first release with the device switch on already has the fixes of point 1, or the app sends the version of its rules and the server accepts only from a minimum version.
3. A doctor has reviewed the possible ranges. They are wider now, so they no longer catch another kind of sample.
4. Correcting a value works (OD-037), and section 6 of `docs/architecture/auto-accept-floors.md` is met.
5. **SV1 (`2a522bb6`).** A range printed in words ("below 200") now counts as read, so the device accepts such a value by itself where it waited before (score 0.85 before, 1.0 now, limit 0.99). While the server switch is off it is still stored as waiting. Measure these
   rows again for the floors document. A value exactly on a strict limit without a printed flag (200 against "below 200" or "< 200") is accepted too, although the app shows it as High: let it wait.

### Read again at `09d5b255`: other samples and persons wait, server switch off

- Database: with all migrations of this head in a throwaway database the switch is off, the checks and rights are those approved before, and 18 pgTAP files (755 tests) pass.
- Upload: when sending the file fails, the document never becomes ready, so its values are shown nowhere and go with the nightly cleanup. Values are read from the file as it is stored, so nothing of a removed page is sent.
- The holds asked for earlier, and SV1, are in with tests. In my own trials other samples, earlier results and a labelled second person wait. **Still accepted on the device, so point 1 above stays open:** a second person named without a
  colon after the label or without a label, a page headed as a trend, and two different dates printed without a colon. Let the labels in `metadata.ts` match without a colon and add the heading in `parse.ts`, or let the page wait as a whole.
- **CV1, Medium,** applies here too: `packages/core/src/review/answer.ts` keeps 12 significant digits, the database takes six decimals. Some converted values can't be changed by a person. Use one shared rounding to six decimals.
- Not run: integration tests, browser and Android flows, a phone, the hosted project. No CI run was found for this commit.

### Read again at `bf56bbe7`: the difference only

- The forms listed above now wait, with tests; an ordinary report with one name and one date is still accepted. The new patterns stay fast on very long lines (at most 14 ms in my trial).
- "Check them" on the Saved screen shows only when values wait and the signed-in person may check for that person; until the role is known there is no button, and the server still decides. The note after Cancel names nobody.
- **Still accepted on the device, only of importance once the server switch goes on:** a second person with an age but no sex, with an age in months, or with the sex before the age; "Patient" without a colon; two dates under "Drawn"; the headings "Trends" and "Comparative report". Single words will not end this list: let a file wait as a
  whole unless its one name and one date are certain. Point 1 above stays open.
- CV1 is still open in this branch; the fix is in STORY-114 (`97d00771`).

## Decision note: consent records go with the person

Reviewed at `7185e8f5` against OD-031, `docs/compliance/CONSENT.md` section 5.1 and `docs/compliance/DATA_INVENTORY.md`. Run on a local database: the whole pgTAP suite (93 files, 3,663 tests) and extra cases.

| Record | When the account is deleted |
| --- | --- |
| The person's own agreements (privacy, family, disclaimer) | Deleted, as before |
| Made by anyone about this person, before they took their profile over, also withdrawn ones | Deleted (new) |
| Made by this person about somebody else | Stays, without their account id |
| About or by anyone else | Unchanged |

- Nobody can trigger it for somebody else: only the server's job can run the deletion, for an account that asked for it itself at least 7 days ago. Signed-in callers are refused on both functions and can't change or delete a record.
- Undo: nothing is deleted before day 7, and an undone request is never carried out, also not 30 days later.
- The one-time clean-up matches only managed records without a person. The app never writes one like that, so proof for people who stay is not touched.
- The new test fails without the fix (5 of 14 fail with the old deletion function).
- Backups keep a deleted record for up to 7 more days.
- Not run: integration tests and the hosted project.

## Decision note: full stop after a pasted invite link

Question: may "Use an invite" ignore closing punctuation, as in "Please open <link>."? Yes. A token is exactly 43 characters from `A-Z a-z 0-9 _ -`, so none of `. , ; : ! ? )` can belong to one, and no other token can come out.

- Rule, in `parsePastedInvite` only: `parseInviteLink(word.replace(/[.,;:!?)]{1,3}$/, ''), o)`. The limit of 3 keeps it fast for any text. Links opened from outside the app and the check of the whole text stay as they are.
- Tests, accepted: each of the seven characters, `).`, `!!!`, the same link twice with different punctuation.
- Tests, refused: 42 or 44 characters and a full stop, `.This`, `-.`, `%2E`, four full stops, another origin, http, a user-info address, the token in the query, two different links of which one ends in a full stop.

## Decision note: the stored backup is checked from the listing

Question: does the monthly check need a key that can read a stored dump? No. That key also covers the documents bucket, so read access would open every report, and the first bytes of a file prove little. Name, date and size catch a missing or
cut-off dump. `backup.sh` checks the age header before the upload. Only the owner's quarterly restore proves that a stored file opens.

## Decision note: a limit on the token refresh

Question: refresh tokens are single use. What if the app gives up on a refresh that the server did carry out?

Checked in the source of GoTrue v2.199.0 (`internal/tokens/service.go`, https://github.com/supabase/auth, tag v2.199.0, read 23 Dec 2026) and run on that image, with rotation on and a reuse interval of 10 s:

- The same token sent again gives the same new token, however late, as long as that new token has not been used itself. So giving up and trying again is safe.
- A request the app hung up on can also simply be repeated.
- A token two steps old, used after the reuse interval, ends the whole sign-in. The person signs in again.
- The version and these settings of the hosted project are not verified.

Decision proposed to the team lead, built in `a33df297` (all four points read there, unit tests run, no phone):

1. 15 s per attempt in both apps. The server stops a request after 10 s by default. Running out of time counts as "no connection", never as a refusal.
2. Web (`packages/core/src/session.ts`): save a refreshed session only if the stored refresh token is still the one that was sent and nobody signed out. This must come together with the limit.
3. Web: sign-out waits at most 10 s in total, then clears the browser.
4. Phone (`apps/mobile/src/supabase.ts`): the limit goes on the refresh request only. The library then answers "no session" for up to 60 s after a failure, and that must never be read as signed out.
