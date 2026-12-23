# Open follow-ups (from the reviews and the team lead's notes, collected 23 Dec 2026)

Items that are still open and are not recorded elsewhere in the repo, gathered from the agents' review and build reports
and the team lead's working notes when the project moved to new models. Each was checked against `main` and the open PR
branches on 23 Dec 2026; fixed or already recorded items were left out. The PR-by-PR next steps are in
[../STATUS.md](../STATUS.md). When an item is done or moves into a story, PR or review doc, delete its row here.

| Item | Area | PR or story |
| --- | --- | --- |
| A non-array `p_hashes` makes Postgres log the hash ("malformed array literal") before the function body runs. Take `p_hashes jsonb` in a later migration and refuse non-arrays, or record it as an accepted residual in THREAT_MODEL (P-M7). | security | #121 S5-A9, STORY-009/010 |
| A9 Info items: pin "HEAD gives 200 and an empty body" in the STORY-010 int test; the protected STORY-009 request test is named "is not cached" but does not check `cache` (needs an amendment); add "PostgREST echoes query values in its errors" to the THREAT_MODEL S5-A6 R6 note. | security | #121 S5-A9 |
| The value-size bound added to the review guard is not on the insert path. Add a check constraint `lab_values_value_normalised_range` in a later migration, after counting rows that would break it. | backend | #102 S5-A10 (merged) |
| Write the client rule "apps never read, log or show PostgREST `details` or `hint`" in docs/security, enforce it with an ESLint rule and a core canary test. The hosted Postgres log can keep DETAIL text for service-role failures; that retention is an open threat-model item. | security | #102 S5-A10 |
| The server's `document_pages.text_source` has no `embedded_ocr` value. Widen the check, require `text_layer` in the auto-accept gate, and have the pipeline write `embedded_ocr` (the client already fails closed). | security, backend | #120 auto-accept floors; needed by STORY-108 (S5-A12): without it a PDF with an OCR layer cannot be saved |
| Accepted rows do not record which thresholds version accepted them, so a wrong floor cannot be demoted selectively and old sideloaded APKs cannot be told apart. Send `thresholds.version` with the row. | backend | #120 |
| The comment in migration `20261222080000` overstates the insert rule: any writer for the profile may add values to an open upload (intended, security M3). Reword the comment. | backend | #120 |
| v1.1: a canonical-unit-per-marker table generated from the dictionary, plus a CI drift check, so the server no longer trusts the client's unit mapping for auto-accepted values. | backend, clinical | #120, v1.1 |
| Auto-accepted values count as "checked" on the Home card but have no path to be checked later (the review queue lists pending values only), so they stay on charts as Unverified. TL noted "v1.1 with the S5-B10 report page"; no story or plan row says so. | design, web, android | #125 S5-A11, STORY-014 |
| `purgeHttpCache()` is fire-and-forget at sign-out. Await it before the sign-in screen draws, as S5-A7 R3.2 asks for engine temp files. | security, android | #112 (merged), STORY-080 |
| S5-A7 follow-up for a small ci/test PR: check `engine-*` temp files per stage, and add a sign-out while an intake copy is held. `s5a7-checks.sh` says an engine refusal is not covered. | android, ci | #94 (merged), STORY-001 |
| Trends: FLAG_SECURE on the point-details and add-test sheets is proven by mechanism only, and `TRENDS_SCREENS` is unused. Add a Maestro or adb `dumpsys window` check with the details sheet open. | security, android | #105 S5-B7 (merged), STORY-026 |
| The Trends e2e no-leak check does not look for the profile id, marker display names, the lab canary or `history.state`. The spec is protected, so this needs an amendment script. | security, web | #105 S5-B7 (merged) |
| `trends_counts` also answers a GET (optional hardening: refuse when `request.method` is GET), and it returns per-marker counts where the client only uses the pending total (minimise). | backend | #105 S5-B7 (merged) |
| Release residual: the signing job signs whatever the build job produced, so a compromised build could swap the APK and its hash. The owner's approval in `production` is the real control, because agents push as the owner. Record this in CI.md or the threat model. | security, ci | #118 (merged), STORY-089 |
| Before the first release, check that `expo-dev-client`, which is in the release build's plugin list, adds no dev menu, launcher or network surface to the shipped APK (docs site was blocked; read the package source). | security, android | release, STORY-089 |
| The core no-network lint for `extraction/`, `insights/` and `pdf/` (owed since S5-0a) is not in `eslint.config.mjs` on main. | security, ci | S5-0a, #66 |
| CI check: a protected test may change only together with an amendment script in the same PR. The pre-guard hook reads only main's protected lists, so a protected file on an unmerged branch is unguarded. | ci | general |
| Unanswered: why CI on #92 missed the STORY-085 M5 failure that later broke main (do the ops tests run when only `apps/mobile` changes?). | ci | #92, #109 |
| The e2e harness (`resetSql()` in `e2e/support/seed.ts` and the seeders) truncates account and family tables and refuses no non-local database. Add a guard in the DB connector that allows only loopback or the Docker gateway, with a test. | ci, security | #104 S5-B5 (merged) |
| Local only: the shared web seed helper collides on `groups_pkey` at `--workers` above 1, and hooks time out at high load. `--workers 1` is the reference. | ci | #113 S5-B9 |
| The protected helper `signInAs` uses the 5 s default expect and flaked on a loaded machine. Suggested: a global expect timeout in the Playwright config. | ci, web | #114 S5-B8 |
| Protect `e2e/web/STORY-073-calm-bar-settings.spec.ts` (came with #124) in the next amendments batch. | ci, web | #124, STORY-073 |
| Unverified: `adb_recover` lines did not show in some Android logs after #126. The check ran on a stale checkout; confirm the merged scripts emit them. | ci, android | #126 |
| If STORY-067 fails again after the wait-for-sign-in amendment, treat the AppRoot deep link at boot as a real bug, and check whether RN URL events arrive before the listener attaches. | android, security | #105, STORY-067 |
| Shared `Sheet.tsx` now focuses the opener synchronously on close (WebKit race fix). Watch the other sheet tests in CI. | web | #100 S5-A8 |
| "See on report" in the trend details is drawn but does nothing until S5-B10 supplies `onSee`. S5-B10 is now v1.1, so in v1 it is a dead button: hide it or wire it. | web, android | #105 S5-B7 (merged), STORY-084 |
| Trends: reset the scroll offset when the level changes (presets to all tests). Logged as v1 polish. | android | #105 S5-B7 (merged) |
| Trends design Lows L2 to L7: waiting-panel icon (web emoji, Android none); TR-2 error state has no table toggle; web chart text in px, not rem; `trend-stack` is a presentation rect, not a button (record in the contract); band fill not a token; Android preset and close sizes differ from the contract. | design | #105 S5-B7 (merged) |
| Trends design Lows L8 to L13: person button misaligned at 768 and 1280; multi-series summary is one run-on sentence; point and summary sentences are built from English fragments (move to templates before Hindi); TR-2 keeps `whose-button` (record in the contract); Android lacks focus return, an empty-series "No results" and a checked state on the toggle. | design | #105 S5-B7 (merged) |
| Trends design, also open: M6 Android chart text against font scale (needs a device); chart at 1280 is 360 tall, not 420; tooltip cut at 360 px with 200% zoom (let `max-width` win below 20rem). | design | #105 S5-B7 (merged) |
| The six status icons were never screenshotted at 24, 32 and 40 on both platforms, and the Android View-drawn shapes differ from the web paths. | design, android | #101 S5-B6 (merged) |
| Global `overflow-wrap: anywhere` on `body` and `.page-title` (`apps/web/src/styles.css`) breaks words inside the word at 200% text. Reviews saw it in the export title and in the nav ("Trends", "Home"). #124 fixed only the Calm Settings label. | design, web | S4-9 design 19; #105, #125 |
| Activity has no label for the owner's export, so it reads "<name> made a change". Add an `activity.export` sentence on web and Android. | design | S4-9, STORY-087 |
| S4-10: the deletion deadline time is formatted in the device time zone with no zone shown. No `timeZone` option was found in apps or core on main. Suggested: India time. | design, web, android | S4-10, STORY-088 |
| Health summary Lows left as follow-ups: 6 Android glyphs approximate the web ones; rest of 8 (unit words in the change sentence, and "reported as" missing from a converted card's label); 10 Calm Home order (Emergency card before Add a report); 11 section headings the same size as card names; 12 no-break space between number and unit (needs a protected-test amendment). | design | #114 S5-B8, STORY-028 |
| Health summary: nothing on a card says it can be tapped (contract gap, design-manager to add a cue); every card's href is `/trends`, so a new tab lands on the list; nits: `aria-label` on a `div` with no role, unit words at the end of the name. | design | #114 S5-B8 |
| The summary provider never retries a failed "who can check" read (minor app issue found while chasing a flake). | web | #114 S5-B8 |
| Reports: on Android, focus does not return to "Go to year" when the year sheet closes (Minor follow-up). | design, android | #113 S5-B9, STORY-025 |
| Android disabled Button should use the Material 3 disabled colours, as the web now does (two filled main buttons on the phone). This needs an amendment of the protected opacity assertion in `STORY-006.upload-screens.test.tsx`, and it conflicts with STORY-103 AC11 ("disabled opacity unchanged"). Due before the slice ships. | design, android | #121 S5-A9, STORY-103 |
| Duplicates: the 10 s limit on the repeat check is the builder's number, for the TL to confirm; copy `upload.repeat.reasonFor` for "Save for <name> anyway" (contract amendment); `repeatNote` stays in the status region and can mask a later name-mismatch sentence. | design | #121 S5-A9 |
| After a lost answer, a 404 or 403 to `complete` says "may not be saved" although the report can be there (security LA2, Low). Add a sentence that sends the person to Reports; design proposes the words. | core, design | `fix/write-outcome-truth` |
| The browser tests AC-4 and AC-5 of STORY-108 prove little while auto-accept is off. Strengthen them in the pull request that switches it on. | qa | S5-A12 |
| Reports in Calm at 320 px and 200% text: "Prescription" and "Handwritten" break inside the word. | design, web | STORY-058 sheet branch |
| Back on the upload review screen cancels the upload and drops edits silently (Back = Cancel). Consider "Discard this report?" once a field has been edited. | design | #100 S5-A8, STORY-011 |
| Code tidy-up: the review-form logic is duplicated in web and mobile (`reviewForm.ts`, `suggest.ts`); move it to core and give core a `commit(values?)` instead of mutating `UploadInput`. Type words exist three times (`documentType.*` unused, `upload.type.*`, `reports.type.*`); reconcile. | web, android | #100 S5-A8, #113 S5-B9 |
| Upload review: axe has no case for the type sheet or Calm, and there is no 200% zoom check. | web | #100 S5-A8 |
| Values to check, nits: opening a value that belongs to another person shows "All done." for the chosen person; the decorative progress bar under each report row is not drawn; Calm Home shows "No results yet" above the values-to-check card; contract section 6 still to say side by side only from 1280x800. | design | #125 S5-A11, STORY-014 |
| Android upload leftovers: chip without its icon; frame padding (a protected test pins it); Calm initials on UP-2; a disabled button's reason is in the TalkBack hint only; after the first close, every Home mount puts focus on "Add a report". | design, android | #94 S5-A7 (merged) |
| `DocumentUpdateApp` ("update the app" for a file with an unknown encryption version) is mounted in no app and `readDocument` has no caller, on main and on #113, so STORY-057 AC5 is not met in what ships. | web, android | STORY-057 |
| The same-date, lab and values comparison (`isContentDuplicate`) has no caller, on main and on #121. Decide between STORY-108 question A12-Q3's two options. | web, android | STORY-010, #121 |
| `list_my_consents_elsewhere` has no caller: a person who left the family cannot find a consent they recorded there. | security, web, android | STORY-101 |
| Owner or clinical decision: the plausibility cut-off for a WBC printed in a count unit (a value in thousands) is UNVERIFIED; the working default sends such values to review. It is not in OWNER_DECISIONS.md or DICTIONARY_NOTES.md. | clinical | #60 S5-A2, STORY-012 |
| The Home key-marker list is specialist judgement, not a published list. The owner was told a clinician should check it; nothing records that. | clinical | #114 S5-B8, STORY-028 |
| Owner gate: no ops script exists to measure optimised file sizes from the owner's local real reports, so the upload cap (TL-7) stays provisional. | backend | S5-A6, TL-7 |
| Proposal waiting for the owner (asked 23 Dec 2026): split the CI so the web is not held up by Android: (a) web-first and Android feature PRs, (b) the Android job only when mobile or e2e-mobile files change (core and backend nightly), (c) Chromium-only web e2e on PRs (Firefox and WebKit nightly and before release). | ci | CI |
| Owner decision pending: narrow the pre-guard rule that treats any `>` in a command naming a protected test as a write. Auto mode refused the change; it was to go to the owner. | ci | `.claude/hooks/pre-guard.mjs` |
| Owner action: leftover remote branches (merged heads, `wip/2026-12-23/*`, `fix/http-cache-test-order`) cannot be deleted from the session (the proxy refuses). The owner deletes them in the GitHub UI; the list is in docs/STATUS.md, "Old branches". | ci | repo hygiene |
| `find_duplicates(uuid, text[])` can still put hashes in the database log when the array is malformed. Remove or replace it after #121. In work: `fix/find-duplicates-leak`. | backend, security | #121 |
| The "already a member" screen after an invite link is overwritten by Home; and an invite link opened during "About you" is not taken up afterwards. | android | STORY-067, #140 |
| axe: `li` elements inside a `radiogroup`. | web | STORY-073 |
| Standard Home still shows a leftover "2 pages" harness box. Remove it before the first family build. | android | first release |
| Standard Home: nothing is shown while the people load (up to about 20 s), and focus on opening is not settled. | web, android | STORY-058, #146 |
| Upload content can sit under the Android status bar. | android | STORY-001 |
| "Whose reports?" sheet runs off a 720 px high screen: with 11 people the last one cannot be pressed. Blocks v1. | web | STORY-058 |
| "Close" splits over two lines at 320 px in "Whose reports?". | web | STORY-058 |
| Network reads without a time limit on Android. In work: `fix/android-request-limits`. | android | #146 |
| Stored pick of a person who was withdrawn shows the name and age to the owner when the withdrawn list cannot be read (security L1, L2 of #146). In work: `fix/story-058-stored-pick`. | web, android, security | #146 |
| The app's own update check (STORY-089) is not built, and the release gate now requires it. | android | STORY-089, STORY-111 |
| Three STORY-009 Android flows are not in the protected list. | ci | #121 |
| css-what advisories in the dependency audit. | security | general |
| A later change that keeps data longer or shows it to more people needs each person's agreement before it takes effect: write this into the release rules. | compliance | OD-032, STORY-110 |
| STORY-071 and STORE_CHECKLIST A5: the note about the policy screen needs updating. | compliance | STORY-071 |
| Web previews are not behind the release text gates: never share a preview with the family. | ci, compliance | #142 |
| When the real package id is chosen: `app.config.ts`, `PACKAGE_NAME` in nativeUpload.ts and the STORY-095 test (amendment) change together. | android | OD-022 |
| Owner to confirm that the signing secrets exist only in the GitHub environment `production`. | security, ci | release |
| STORY-006 AC8 golden test (`optimise-strip-active-content`, all pages kept) goes over Vitest's 5 s default on a busy machine (seen twice on 23 Dec at load 30; 6 of 6 pass alone). Whether the first failure had the same cause is not known. Make the fixture loop faster or split it per file; don't only raise the limit. | document processing | STORY-006 |
| Withdraw consent dialog (web): it grows when the dates load, so Cancel and Withdraw move down under the person's finger. No wrong action is possible (Withdraw is disabled until then). Fix with a red test: hold the preview request, note Cancel's box, release it, expect the same box. The protected STORY-101 AC9 test also needs a wait for "deleted by" before its second Cancel click (fast path). | web | STORY-101 |
| Changing the phone's text size while the app is open recreates the screen (the app does not handle `fontScale` itself), so an upload in progress is lost. Read in the build settings, not tried on a device. | android | STORY-001 |
| Hosted Supabase Auth: the owner checks that refresh-token rotation is on and the reuse interval is 10 s, as in `config.toml`; the hosted version is not known either. | security, owner | `fix/token-refresh-limit` |
| `STORY-026-trends-layout.spec.ts` is not protected yet: show it red on main, and make its word-split checks fail when they match nothing. | ci, web | S5-B7 follow-up |
| Unfinished uploads (`uploading`) show as reports in lists, years and counts, and by id. Hide them before a family release. In work: `feat/s5-b9-followups` (screens) and `fix/find-duplicates-leak` (duplicate check). | backend, web, android | #113, #121 |
| "Download my data" on Android: a failed or stopped save must not leave a half-written file, and Stop must work. The save itself is fixed on `fix/story-087-android-export`. Before a family release. | android, security | STORY-087 |
| The emulator goes offline within seconds in about one in six engine self-tests (8 of 45 runs). One log shows adb's "device offline" shortly after the snapshot loads. Cause not proven. In work: `ci/engines-selftest-diagnostics`. | ci | #138 |
| The Android job is at its 40-minute limit: #114 was cut off on 23 Dec with every flow green so far. Run the flows in parallel parts (`ci/android-parallel`) before more flows land. | ci | #114, #113, #121, #125 |
| Trends list clips at 320 px with 200% text in Calm. Design rules on it. | design, web | #147 |
| Deleting a person can leave consent rows about them. They are deleted too (OD-031). In work: `fix/consent-rows-deleted-with-person`. | backend, compliance | #119 |
| Joining a family and the handover accept consent to an older text version. Accept only the current texts. | backend | STORY-110 |
| Sign-in outage answers (#143), two Low items: the whole wait can reach about 7 s, and no test checks the functions that read the token themselves. | backend | #143 (merged) |
| Web: opening a report's file depends on the browser's viewer; it becomes a download with a clear message. In work: `fix/web-open-file`. | web | STORY-057, #113 |

## Traps not written down elsewhere

docs/STATUS.md ("Known traps"), CLAUDE.md and docs/team/BUILDER_BRIEF.md hold the main ones. These are the rest.

- A migration still on an open branch can be edited in place, and an existing local stack does not re-apply it: use `--fresh-stack`. **In repo:** CLAUDE.md. Any shared or staging database that applied an earlier version of `20261222080000` (auto-accept) also needs a reset.
- The container is reclaimed during idle gaps between turns: running agents stop with no message, and uptime reads 0 at the next wake-up. Resume them; don't start new ones.
- Several local stacks at once exhaust memory (one review ran with 0 free); stop old ones with `pnpm test:local ... --down`.
- Under load, two large web specs take about 27 minutes, past the 20-minute Playwright global timeout: add `-- --global-timeout 0` locally.
- FLAG_SECURE screens give blank screenshots, so Android design evidence comes from Maestro view-hierarchy dumps. **In repo:** docs/CI.md (screenshot and android-flows sections). The dumps also list nodes that TalkBack hides, so judge by the label, not by the node list.
- React Native's `fetch` with `cache: 'no-store'` adds `_=<time>` to a GET, which breaks a signed URL. On Android send the `cache-control` header and no `cache` option.
- PostgREST answers any RPC by GET, whatever the function's volatility. POST-only is enforced in the function (`request.method`) or by client tests.
- PostgREST and Postgres echo argument values in errors and in the server log (malformed array literal, filter parse errors). Hashes and ids never go in URLs or loosely typed parameters.
- Playwright's `click()` refuses an `aria-disabled` button; tests press deliberately disabled buttons with `{ force: true }`.
- WebKit never loads a hidden lazy `<img>` (the review crop), so the review page renders in its own module worker (OffscreenCanvas, Safari 16.4 and later). Firefox page-close behaviour for held answers (keepalive, `beforeunload`) can't be run locally.
- The STORY-085 guard fails on the word "stand-in" even in code comments; main went red twice from comments.
- Many documentation sites are blocked from the cloud session (Google support, Expo docs, Android developers, Supabase, AWS). Raw GitHub sources often work; otherwise mark the fact UNVERIFIED. The proxy also refuses remote branch deletion and `gh api` calls on third-party repos.
- Scheduled wake-ups have a one-hour minimum; subscribe to PR activity to be woken by CI results. Auto-merge is refused on a PR that is already clean and green; merge it directly.
