# Release gates

Owner: qa-lead. Status: discovery approved 19 Dec 2026; decisions cited as OD-xxx. A release is a version tag on `main`;
the owner publishes it (devops-release only drafts). A gate is passed only with the evidence named
below, linked in the release checklist issue. Numbers marked "proposed after the first golden run" are not set.

## How to read this
- Checker = who verifies and signs. Evidence = what they must attach (CI run link, file, output).
- Any gate failing blocks the release. A waiver is possible only by the owner in writing in
  `docs/OWNER_DECISIONS.md`, never for gates marked NO WAIVER (health-data safety, security,
  compliance, signing).
- Reason for the structure: the team lead's rule that an agent's report is a claim, not proof.

## Gates

| # | Gate | Pass condition | Checker | Evidence |
| --- | --- | --- | --- | --- |
| G1 | All CI green on the tagged commit | Every required check green on the exact tag commit, no skipped required jobs, no tests newly skipped/quarantined since the last release without an issue. A quarantine never applies to a release: while issue #3 is open, `STORY-093-pseudo-locale` must report `QUARANTINED (issue #3): PASS` in the `android` job summary of the release-candidate commit (owner or devops-release checks it) | qa-lead | CI run URL; list of quarantined tests with issues |
| G2 | Acceptance tests intact | No protected test (`.claude/protected-tests.txt`) changed since last release without a qa-lead-approved reason; every STORY in scope has a passing named test | qa-lead | Diff of protected paths; traceability table (`docs/stories/TRACEABILITY.md`) with test links |
| G3 | pgTAP role matrix complete | Every cell of the PRD matrix, allowed and denied, passes; RLS-enabled-on-all-tables test passes. NO WAIVER | qa-lead + security-engineer | pgTAP output with plan count; matrix-to-test mapping |
| G4 | No open high or critical security findings | security-engineer's findings list has zero open high/critical; medium findings have an owner and date. NO WAIVER for high/critical | security-engineer | Findings list in `docs/security/`; dependency audit and secret-scan results for the tag |
| G5 | Extraction accuracy at or above the floor | Per-field precision and recall at or above the floor in `golden-floor.json`, AND wrong-but-confident auto-accepted values at or above the stricter floor. Process decided (OD-006, 19 Dec 2026): measure on the first golden run, propose floors per field with the sample counts, owner approves, floors only ever raised (TEST_STRATEGY section 8). **Floor values are not set yet.** Until approved, this gate is "baseline recorded and no regression versus the last run" and a release cannot claim extraction readiness | document-processing-engineer + clinical-data-specialist propose; qa-lead verifies; owner approves the floor | Golden report artefact; `golden-floor.json` approval entry |
| G6 | No page with lab values removed | PDF page-removal suite: false removals = 0 including summary-looking pages that hold values. NO WAIVER (follows REQ-004) | document-processing-engineer + qa-lead | Test output; fixture list |
| G7 | Restore test passed in the current calendar month | The monthly CI restore run is green (OD-001, decided 19 Dec 2026: fresh dump, throwaway key, restore into throwaway Postgres, exit codes only, prints PASS/FAIL) and dated in the same month as the release; the owner's quarterly hand restore of a real stored dump is within the last 3 months; newest nightly backup less than 36 hours old at tag time | devops-release; qa-lead confirms; owner confirms quarterly restore | Restore job run URL and date showing PASS; owner's dated note; backup freshness output. No counts or data in logs (public repo). GitHub can disable scheduled workflows after 60 days of inactivity (PRD limits), so evidence must show the run actually happened |
| G8 | Backup security | Backup object `db-YYYY-MM-DD.dump.age` is ciphertext, plaintext never written to disk, no key or identity in repo or logs, B2 lifecycle rules present (hide after 5 days, delete after 1 more day) | security-engineer | Test output; lifecycle rule output without secrets |
| G9 | Compliance sign-off | compliance-reviewer signs: `STORE_CHECKLIST.md` items for this release complete, `DATA_INVENTORY.md` matches what the build collects, consent and privacy text current, disclaimer present, account deletion and data export work. NO WAIVER | compliance-reviewer | Dated sign-off comment on the release checklist |
| G10 | APK signed with the release key | `apksigner verify --print-certs` on the APK shows the release certificate fingerprint recorded in `docs/CI.md`; not the debug key | devops-release; security-engineer confirms key handling | Command output |
| G11 | APK SHA-256 published | The Release carries an asset named `SHA256SUMS` listing the APK's SHA-256, and the value is in the Release notes; a fresh download of the APK hashes to the listed value | devops-release; qa-lead re-downloads and compares | Hash from the downloaded asset |
| G12 | Update check verified | (a) Before publish: E2E on the emulator against a local mock of the GitHub latest-release endpoint: with a newer version the app shows "update available" and opens the download; with the same version it shows none. (b) After the owner publishes: a manual post-publish smoke check on the previous APK against the real endpoint (the API excludes drafts and prereleases, so this cannot run earlier). Part (a) is required to tag; part (b) is recorded afterwards and a failure means the Release is pulled or fixed | android-qa | Maestro output for (a); dated note and screenshot (synthetic data) for (b) |
| G13 | Target SDK and install smoke | APK targets API 36 (`aapt dump badging`); installs and launches on the API 36 emulator | android-qa | Command output |
| G14 | Accessibility: web | axe: zero violations on every page at 360/768/1280 in 3 browsers; keyboard-only and 200% zoom runs pass | web-qa | Playwright report |
| G15 | Accessibility: Android | Android Accessibility Scanner run on every key screen (sign-in, consent, Home, Reports, Trends, review, Doctor Mode, emergency card): zero open findings; TalkBack script passed; font scale 1.3 and largest-size runs pass; 48 dp targets assert passes. Scanner and TalkBack are manual (the scanner has no documented automation) | android-qa | Checklist with date, device/emulator, screenshots (synthetic data) |
| G16 | Offline and privacy behaviour | Own records and emergency card open in flight mode; other members' records absent from cache; cache wiped on sign-out; no health data in logs (log-leak test) | android-qa + security-engineer | Maestro output; log-leak test output |
| G17 | Sign-in and invite end to end | Stand-in-provider sign-in test passes in CI (OD-019); the owner has signed in with the real test Google account on the release APK and recorded it; sign-up without invite is rejected; invite expires after 7 days and works once | qa-lead; owner for the manual check | Test output (REQ-033, REQ-034, REQ-025); owner's dated note |
| G18 | Account deletion and export | Deletion request is created and the account's live data is purged within 23 days of the request; B2 lifecycle (hide after 5 days, delete 1 day later, runs daily) removes every dump at most 7 days after upload; everything, backups included, is gone within 30 days of the request; data download works; web page reachable. Confirmation is shown at request time with the completion date in app and web, no email promise (OD-012); owner-only "export everything I can see" works for the owner and is denied to other roles (OD-003) | compliance-reviewer + web-qa | Test output; lifecycle rule output; purge-job test |
| G19 | Storage and keep-alive health | Latest keep-alive run succeeded; storage-usage report shows total below the 70% alert (or the alert fired and is acknowledged); routing test for R2 to B2 passes | devops-release | Job run links |
| G20 | Flake and quarantine | No quarantined test older than 14 days; flake rate on the last 20 main runs reported | qa-lead | Quarantine list; CI history |
| G21 | SBOM and licences | SBOM attached to the draft release; no disallowed licence | devops-release; security-engineer | Asset link; scan output |
| G22 | Install guide and disclaimer | Install guide present for the release; in-app disclaimer ("not a medical device; consult a doctor") visible | compliance-reviewer | Screenshot; doc link |
| G23 | Real-device Gemini Nano check (when the release includes REQ-010) | On one supported phone: suggestions appear only in review; with Nano unavailable the parser alone works | android-qa | Dated note with device model (owner-provided phone, OD-018) |
| G24 | Owner approval | The owner has read the release checklist and publishes the Release | Owner | The published Release |
| G25 | Consent texts promise only what is built | Release run with `FHR_RELEASE_GATES=1`: `ops/test/STORY-091.release-texts.test.ts` fails unless the shipped consent texts (keys `consent.family.withdraw`, `policy.choices.c1`, `policy.choices.c3`, and any non-blank `deleteAccount.body` or `deleteAccount.told`, which always need STORY-088) promise nothing that is not built: a download promise needs STORY-087 and a deletion promise needs STORY-088 marked done in `docs/STATUS.md`, as a line `- STORY-087: done (PR or test evidence)` (the team lead writes these lines when the story merges). Without those lines, the texts must no longer promise download or deletion. NO WAIVER (it is a consent statement) | qa-lead; compliance-reviewer confirms | Test output of the release run with the switch on; the two STATUS.md lines |
| G26 | Hosted Auth settings confirmed | A manual checklist that no test can run, done by the owner on the hosted Supabase project and recorded with a dated note and screenshots (no keys, no secrets): (1) sign-up is allowed (`Allow new users to sign up` on; with it off Auth answers 422 before the hook); (2) the Email, Phone and Anonymous providers are off; (3) the Before User Created hook is on and points at the Postgres function `public.hook_before_user_created`; (4) Google is the only provider that is on, with `Skip nonce checks` off and `Allow users without an email` off; (5) manual linking is off. Sign-up being on is only safe because of (3), so a release is refused if either is unchecked. NO WAIVER | owner; security-engineer reads the note | Dated note and screenshots on the release checklist issue |

## Process
1. The `release` workflow is started by hand from `main` (Actions, release, Run workflow), on a commit whose CI is green. There is no tag trigger: the workflow leaves a draft, and the tag is made when the owner publishes it. The workflow sets `FHR_RELEASE_GATES=1`, which switches on the placeholder gates in `ops/test/STORY-091.release-texts.test.ts` (no `[OPEN` or "owner to fill in" in the catalogue, the shipped consent texts or the public pages; the privacy text names the storage regions). PR CI leaves it unset and shows those tests as skipped, so a PR never waits on owner data. A release run where they are skipped does not pass G9.
2. qa-lead opens a release checklist issue listing G1-G26 with checkers; each checker adds evidence.
3. compliance-reviewer (G9, G18, G22) and security-engineer (G3, G4, G8, G10, G16) sign last.
4. devops-release drafts the GitHub Release with the APK, `SHA256SUMS` and SBOM; the owner publishes.
5. Any gate that cannot be evidenced is treated as failed, not skipped.

## Reasons for notable choices
- Restore test in the current month: backups that have never been restored are not known to work; the
  (Restore design decided in OD-001: see TEST_STRATEGY section 10.)
  monthly cadence is in the PRD cross-cutting rules.
- Zero false page removals: REQ-004 says no page holding lab values is removed, and only the optimised copy is kept.
- Manual accessibility gates: Google documents the Accessibility Scanner only as an on-device manual tool and says it
  is not a replacement for manual testing (https://support.google.com/accessibility/android/answer/6376570 , accessed
  19 Dec 2026); Playwright's docs say automated checks cannot find all WCAG issues
  (https://playwright.dev/docs/accessibility-testing , accessed 19 Dec 2026).
- Wrong-but-confident floor separate from precision/recall: a wrong auto-charted value is the harmful case.

## Open items
- G5 floor numbers: proposed after the first golden run, then owner approval (OD-006).
- App name and package id (OD-022) are open; gates read them from config.
- G12 and G13 depend on the slice 1 spikes (Maestro on API 36; KVM on the runner) described in TEST_STRATEGY.
- G16 also checks FLAG_SECURE on record screens (OD-020) and Doctor Mode exit behaviour (OD-004).
