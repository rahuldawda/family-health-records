# Slices 5 and 6: PR plan (two tracks)

Owner: requirements-analyst. Written 20 Dec 2026 from the team lead's brief, `docs/stories/TRACEABILITY.md`, `docs/team/TEAM_LEAD.md`
("Balanced flow"), `docs/architecture/DOCUMENT_PIPELINE.md`, ADR-003 (slice 4 addendum), ADR-004, ADR-006, the design specs and reviews in
`docs/design/`, and the open slice 4 branches. Status: **accepted** (team lead, 20 Dec 2026: TL-1 to TL-12 as recommended; owner questions proceed on the defaults in "Decisions" below, which the owner can override). Nothing here adds scope: every PR carries criteria
that already exist in STORY-xxx files. Where a story is ambiguous or two documents disagree, the question is listed below with the
interpretations; the plan follows the recommendation only as a working assumption and says so.

## v1 scope (22 Dec 2026)
Owner decisions OD-026 to OD-028 in `docs/OWNER_DECISIONS.md` ("Decided 22 Dec 2026", with the owner's words): the team lead's proposal,
agreed by the owner. No acceptance criterion changes; this section only says which release each PR ships in. PR rows below that ship
later are marked **v1.1**.
- **v1 (the MVP release):** every PR merged by 22 Dec 2026, plus the PRs in flight: S5-A7, S5-A8, S5-A9, S5-A11 "Values to check",
  S5-B4 to S5-B9, and the auto-accept floors (OD-027). S5-A10 is merged (#102). **S5-A12** (STORY-108) was added on 23 Dec 2026: no app
  called the parser and no client saved a value, so without it v1 has nothing to chart.
- **Input in v1:** digital PDF reports only. Photos and scans are stored but not read.
- **O1 closed (OD-027, option A):** values the app is confident about are auto-accepted, with floors set from the golden-run evidence
  (DOCUMENT_PIPELINE 9.5) and only ever raised (OD-006); doubtful values still go to manual confirmation.
- **O2 stays B (OD-028):** no recompression of scans.
- **Added to v1 on 23 Dec 2026 (OD-036 to OD-038):** correcting a value with a logged reason, then auto-accept: see "Correct and delete"
  below. It takes the list of values, the page view and the edit controls for values out of S5-B10. Deleting a value, deleting a report and the
  screen with the changes were v1 for some hours and are v1.1 since OD-039 (owner, 23 Dec 2026).
- **Added to v1 on 23 Dec 2026 (team lead):** STORY-120, the order of Home and "nothing moves under a finger", web and Android, after S5-B8 (PR #114)
  and before the first family build.
- **v1.1:** S5-B10 (what is left: editing report details and the summary's link to the page); S6-A1 (scans and photos with OCR), built right after v1 while the owner tests v1
  with the family; S6-A2 to S6-A6; S6-B1 and S6-B2 (Doctor Mode); S6-B3 and S6-B4 (search, filters); slice 7 as already planned
  ("Not placed by this plan", TL-2).
- **Slices 9 and 10 stay v1** (team lead, 22 Dec 2026): slice 9 (the STORY-098 AC8-9 tombstone replay; the final deletion email for
  STORY-088 is out of v1, OD-033, owner, 23 Dec 2026) and slice 10 (the release: signed APK, update check, STORY-089,
  STORY-067 AC10; proposed for it on 23 Dec 2026: STORY-109 to STORY-112). The family's production version needs the release, and account deletion is a compliance obligation for a
  store-ready app.
- **Order** (team lead, 22 Dec 2026): S5-A11's fallback "take S6-A3 first" is dropped, so slot 1 does not start v1.1 work before
  S5-A11. The v1.1 PRs keep their order, S6-A1 first.
- **Release per requirement:** the "Release" column in `docs/PRD.md` (MVP table) and in `docs/stories/TRACEABILITY.md` (per story,
  naming the criteria that ship in v1.1 where a story is split). Requirement text is unchanged.

- **Track A, documents in:** upload, optimisation, text-layer reading, OCR, parser, suggestions, duplicates, review of values (REQ-001 to REQ-011).
- **Track B, seeing the data:** trends, health summary, Reports and the document screen, Doctor Mode, the emergency card, search,
  filters, trash (REQ-012 to REQ-017, REQ-019, REQ-031, REQ-032, cross-cutting disclaimer and mg/dL).
- **Slice 5, "a digital report in, checked and charted, on web and Android":** S5-0a, S5-0b, S5-A1 to S5-A12, S5-B1 to S5-B10.
- **Slice 6, "scans, more ways in, Doctor Mode, search and trash":** S6-A1 to S6-A6, S6-B1 to S6-B5.
- Doctor Mode (STORY-029, 030, STORY-078 AC8-12, STORY-070 AC3, STORY-073 AC2) moves from slice 7 to slice 6, because the brief puts it in Track B.

## Decisions (20 Dec 2026)
- **Team lead:** TL-1 to TL-12 accepted as recommended. TL-1 = A (S4-8 owns the trash, restore and purge backend; STORY-070 AC4 is in S5-A10).
  TL-8 is in place: `ci/migration-guard` (#25) now fails a migration older than `main`'s newest. TL-3: the team lead updates TEAM_LEAD.md's
  delivery order.
- **Owner questions, proceeding on defaults the owner can override** (team lead, 20 Dec 2026):
  - O1: auto-accept stays off (null thresholds, everything to review) until the first golden run; then the team proposes floors with evidence.
    **Closed 22 Dec 2026 (OD-027):** A, the owner approved auto-accept with floors set from the golden-run evidence.
  - O2: B for now: no recompression of scans, page removal only. **Owner, 22 Dec 2026 (OD-028):** stays B.
  - O3: the team lead is asking the owner for the phone models; until then timings come from the CI emulator.
  - O4: A: leaving Doctor Mode always asks for the phone's screen lock, even with the app lock off.
  - O5: B: the printed flag, else the range printed on the same report, never another range; the clinical-data-specialist confirms.

## Owner questions (as raised; see "Decisions" for the defaults in force)
None of these stops a PR from being built: each has a safe default the PR ships with. They decide when a behaviour is switched on.

| # | Question | Options | Recommendation | Blocks | Meanwhile |
| --- | --- | --- | --- | --- | --- |
| O1 | Approve the auto-accept accuracy floors that OD-006 says are "proposed after the first golden run" (DOCUMENT_PIPELINE 9.5). | A) approve the floors the team proposes, with the golden evidence (precision with its Wilson lower bound, per source type); B) no auto-accept in the MVP: every value waits for a person. | A, once S5-A2 has produced the first run. | Switching on "confident values from digital PDFs go to charts directly" (REQ-008) in the shipped `thresholds.json`. | `thresholds.json` ships with null thresholds, so every value goes to review and nothing is auto-accepted (DOCUMENT_PIPELINE section 13). Tests use test thresholds. |
| O2 | Approve the tolerance for compressing scanned pages (the legibility floor, DOCUMENT_PIPELINE Appendix A says "owner-approved tolerances"). | A) approve the setting the grid run proposes: zero newly wrong auto-accepted values, recall and precision within a tolerance the team proposes with evidence; B) no recompression of scans in the MVP, page removal only (larger files on the free storage). | B now, A after the grid run. | The size saving on scans and photos in S6-A1 (STORY-006 AC2 still holds: the output is never larger than the input). | Scans are not recompressed. |
| O3 | Which phone models does the family use? (DOCUMENT_PIPELINE Q6, A-Q3.) | A) name the 2 or 3 oldest or cheapest phones; B) the team measures on the CI emulator only. | A: the slowest phone becomes the reference for "a 5-page paper report in under a minute" (REQ-001); the Gemini Nano phone of OD-018 is still needed. | The REQ-001 timing measurement (a release gate, not a PR gate), the device numbers in ADR-010, the real-device check of S6-A6. | CI emulator timings, reported as relative numbers. |
| O4 | Leaving Doctor Mode when the app lock is off (STATUS.md morning batch item 4, touches OD-004). | A) always ask for the phone's screen lock to leave Doctor Mode, even with the app lock off; B) leave at once when the app lock is off. | A (security's recommendation). | S6-B2 only. | S6-B2 is the last Doctor Mode PR; it waits for the answer if needed. |
| O5 | How "High" or "Low" is decided when the report prints no H/L flag (A-Q11). This changes what the app tells a person about a value, so it is escalated (TEAM_LEAD.md, "anything that changes clinical behaviour"). | A) the printed flag only; values without one show "No flag on report"; B) the printed flag, else compare the value with the range printed on the same report; never any other range. | B, with the clinical-data-specialist's confirmation. | S5-B6 (the status rule in the chart data and `RangeStatus`), S6-B4 (STORY-023 AC4 "out of range only"). | S5-B6 can be built with the rule behind one core function; its tests for the no-flag case wait for the answer. |

Hosted setup, not a question: hosted uploads need the owner's R2 and B2 buckets and keys (STATUS.md morning batch item 3). Every PR here
builds and tests against MinIO in CI, as slice 4 does.

## Team lead decisions needed (not owner questions)
| # | Question | Interpretations | Recommendation |
| --- | --- | --- | --- |
| TL-1 | S4-8 lists STORY-070 AC4 and AC5, but AC5 (`delete` and `restore` entries) needs the trash and restore write paths, which no slice 4 row places (STORY-060 trash cells, STORY-061). AC4 (`edit`, `confirm`) needs the edit and confirm write paths. | A) S4-8 carries the trash and restore backend (STORY-060 #9-16, #18, #20; STORY-061 #1-15; STORY-083 AC1-4) with AC5, and AC4 moves to S5-A10 with the edit and confirm policies; B) S4-8 is purge only, seeded as service role; trash, restore, edit and confirm all move to slice 5. | A: one PR owns the trash life cycle of `documents`, and the edit and confirm policies arrive with their log entries (ADR-003 slice 4 addendum: "granting UPDATE without the log entry would make unlogged edits possible"). S5-A10 branches after S4-8 merges, because both add UPDATE policies to `documents` and permissive policies combine with OR. STORY-083 AC7 (values survive the uploader's account deletion) goes with S4-10. |
| TL-2 | "The remaining owner-facing screens" (brief). | A) every not-placed UI story; B) the screens that show stored data: Reports, document screen, search, filters, trash, plus the emergency card. | B. Proposed for slice 7, not placed here: visit summary (STORY-031, 032, which need medicines and allergies), medicines (052, 053), insurance (054, 055), the offline cache (079, 080 except AC3 and AC5, with STORY-029 AC7; STORY-051 AC2-3 and STORY-080 AC3, 5 moved to S5-B3, team lead, 20 Dec 2026), the accessibility sweeps (075, 076, 077), STORY-083 AC5-6, STORY-020 AC3 and STORY-084 AC4 for the visit summary. |
| TL-3 | Doctor Mode was slice 7 (TRACEABILITY "Slice 7", TEAM_LEAD.md delivery order item 7). | The brief puts it in Track B. | Placed in slice 6 (S6-B1, S6-B2). TEAM_LEAD.md's delivery order is the team lead's file to update. |
| TL-4 | STORY-015 AC1 says a `lab_values` insert without document id or page number is rejected; ADR-003's slice 4 addendum makes `document_id` nullable (set null at purge, REQ-032) and `page_no` nullable. | A) a check: `document_id` and `page_no` are required unless `source_deleted` is true; B) keep the schema and change AC1 to "every client insert names a document and a page" (enforced by the insert policy only). | A, in S5-A10's migration; the qa-lead words AC1 to match. |
| TL-5 | Same-file duplicates: ADR-004 2.4 checks the same profile; STORY-009 AC2 and AC3 check the group ("already saved for Fixture Parent" while uploading for someone else). `create-upload` already answers `duplicate` per profile, after it has inserted the row. | A) per profile, as `create-upload` does; B) group-wide, through an RLS read of `documents` by `sha256` and `source_sha256` before `create-upload` is called, so "Skip" leaves no row; `create-upload`'s flag stays as a backstop. | B: "flagged before saving" (REQ-006) means before the row exists, and the reader sees only what RLS already shows. |
| TL-6 | "Labels" (REQ-013): OD-015 says "fixed system list (document type, lab, doctor)"; STORY-023 AC9 lists "Not optimised", "Handwritten", "Source deleted", "Unverified values"; `documents.labels` is free `text[]` today. S5-A6 writes the first label ("Not optimised", OD-013). | A) labels are system flags as in STORY-023 AC9: `labels` holds only `not_optimised` and `handwritten` (a check in S5-A6's migration), "source deleted" and "unverified values" are derived; B) OD-015 read literally: the labels filter is type, lab and doctor, which are already filters, so the labels filter is dropped. | A. If the team lead reads OD-015 as fixing B, that is a change to an owner decision's meaning and goes to the owner. |
| TL-7 | Upload size cap (S4-Q6: "waits for the upload pipeline"). `create-upload` has `maxUploadBytes` in config. | A) set from optimised sizes measured on the local `private-fixtures/` (sizes only, nothing else leaves the machine), proposed in S5-A6's plan with the numbers; B) from the synthetic fixtures. | A: synthetic fixtures do not show real sizes. No number is chosen here. |
| TL-8 | Migration order. Hosted Supabase refused a migration older than the last applied one (ADR-003 slice 4 addendum, the S4-3 rename). Two tracks merge in an order nobody can promise. | A) ranges assigned in the planned global merge order (table below), and a PR that merges out of order renames its file to the next free slot above `main`'s newest before merge; B) one range per track. | A. B breaks as soon as Track B deploys before Track A. Done: `ci/migration-guard` (#25) fails a migration older than `main`'s newest. |
| TL-9 | TRACEABILITY.md says "update this file in every story PR"; Balanced flow says one writer per shared file. | A) feature PRs do not touch TRACEABILITY.md; the requirements-analyst updates it on `main` in a small `docs/` PR after merges, as the team lead does STATUS.md; B) every PR edits it. | A. |
| TL-10 | S4-9 (download my data) and S4-10 (delete my account) both edit the settings screens (`docs/design/mobile/calm-mode.md` settings list), and S5-0b edits the app shell they also touch. | A) S4-9, S4-10 and S5-0b run one after the other in one slot; B) in parallel. | A (schedule below). |
| TL-11 | Spike S1 (Android PDF text extraction and page removal engine, DOCUMENT_PIPELINE 2.4) was planned for slice 1 and has no result in the repo. The web PDF editor is also OPEN (pdf-lib or PDFium-wasm). | A) document-processing-engineer drafts ADR-010 "document engines" at S5-A3's plan stage, with CI-emulator measurements; reference-phone numbers follow O3; B) wait for reference phones. | A. S5-A5 (Android engines) cannot start until ADR-010 is accepted. |
| TL-12 | Chart rendering on web and Android: no library or approach is chosen anywhere. | One ADR (ADR-011) at S5-B7's plan stage. | react-developer and android-developer draft it; every version and licence verified at the time, with URL and date. |

## How the two tracks stay apart
**Owned folders.** A track writes only its own files. The other track may read and import them after they merge, never edit them.

| Area | Track A writes | Track B writes |
| --- | --- | --- |
| `packages/core/src` | `extraction/**` (matching, units, parser, confidence, routing, classify, removal, optimise plans, suggestions, duplicates, job state), `extraction/thresholds.json`; `markers/**` (dictionary, clinical edits only) | `insights/**` (chart series, display unit, status rule, summary, timeline grouping, search expander, filter model, Doctor Mode data, emergency card types) |
| `packages/core/test` | `STORY-001`..`STORY-020` files, `golden/**` | `STORY-013` AC6 is pgTAP; `STORY-016` AC8 and `STORY-021`..`STORY-030`, `STORY-050`, `STORY-051`, `STORY-074`, `STORY-081`, `STORY-084`, `STORY-090`, `STORY-094` files |
| `packages/ui` | nothing (uses what exists) | `RangeStatus`, `DisclaimerFooter`, chart primitives if ADR-011 puts them here |
| Web app | `apps/web/src/upload/**`, `review/**`, `engines/**`, `pages/**` (`PageImage`), `apps/web/public/_headers` (CSP), `apps/web/vite.config.ts`, `apps/web/public/vendor/**` | `apps/web/src/trends/**`, `summary/**`, `reports/**`, `doctor/**`, `emergency/**`, `trash/**`, `disclaimer/**`, `person/**`; the Calm tab contents (`CalmTab.tsx`, `CalmShell.tsx`) |
| Android app | `apps/mobile/src/upload/**`, `review/**`, `pages/**` (`PageImage`), `apps/mobile/modules/fhr-pdf/**`, `fhr-ocr/**`, `fhr-nano/**`, `apps/mobile/app.config.ts` (intent filters, ML Kit), `apps/mobile/app/+native-intent.ts` (share only) | `apps/mobile/src/trends/**`, `summary/**`, `reports/**`, `doctor/**`, `emergency/**`, `trash/**`, `disclaimer/**`, `person/**`; the Calm tab contents |
| Backend | `functions/create-upload/**`, `functions/complete-upload/**`; migrations in its ranges | migrations in its ranges (chart, emergency cards, disclaimer, Doctor Mode log, search, filters) |
| i18n (`packages/i18n/locales/en/`) | `upload.json`, `review.json` | `trends.json`, `summary.json`, `reports.json`, `doctor.json`, `emergency.json`, `disclaimer.json`, `trash.json`, `person.json` |
| e2e | `e2e/*/STORY-0{01..20}*`, `e2e/support/seed-s5a.ts` | the Track B story files, `e2e/support/seed-s5b.ts` |
| Acceptance contracts | `docs/testing/s5/S5-A<n>.md`, `docs/testing/s6/S6-A<n>.md` | `docs/testing/s5/S5-B<n>.md`, `docs/testing/s6/S6-B<n>.md` |

**Shared files: one writer at a time.** These change only in S5-0a or S5-0b, or in a small PR of their own that merges before the next
feature branch is cut:
`packages/core/src/index.ts`, `packages/i18n/src/index.ts`, `packages/i18n/locales/en/common.json`, `apps/web/src/router.ts`, `App.tsx`,
`AppNav.tsx`, `HomeScreen.tsx` (both apps), `apps/mobile/src/AppRoot.tsx`, `apps/mobile/src/secure-screens.ts`, `apps/mobile/src/kit.tsx`,
`apps/web/src/styles.css`, `eslint.config.mjs`, `e2e/mobile/design-screens.yaml`, `e2e/support/seed.ts`, every `package.json` and
`pnpm-lock.yaml`, `backend/supabase/tests/fixtures/*`, `backend/supabase/seed.sql`. The team lead alone edits `.claude/protected-tests.txt`,
`docs/STATUS.md`; TRACEABILITY.md per TL-9.
- **Dependencies** (lockfile) arrive in small `chore/` PRs that merge before the feature that needs them: `chore/s5-deps-pdf` (the PDF
  engine and web file picking per ADR-010, before S5-A2), `chore/s5-deps-chart` (per ADR-011, before S5-B7), `chore/s6-deps-ocr`
  (Tesseract.js per the ADR-010 addendum, before S6-A1). Android native libraries go in the Track A module's own Gradle files.
- **Test data:** each PR seeds its own rows inside its test files (rolled back) or in its track's e2e seed module; the shared pgTAP fixture
  (`rls_fixture.psql`, `rls_documents.psql`) already has one document, page and pending value per matrix target and is not edited.
  If a PR needs a fixture change, it is a `test/` PR first, run against the full pgTAP suite.
- **Home** (NAVIGATION.md, Home region order): S5-0b turns Home into fixed slots, each in its own file that renders nothing until its PR:
  `ShowDoctorSlot`, `SummarySlot`, `EmergencySlot` (Track B), `ValuesToCheckSlot`, `AddReportFab` (Track A).
- **Shared page picture:** `PageImage` (one stored or local page, optional highlight box and scale) is built by Track A in S5-A6 (web)
  and S5-A7 (Android), with its props fixed in the S5-A6 contract. Track B uses it from S5-B10 on and does not change it.
- **Value screens** show `DisclaimerFooter` (STORY-090 AC3) and `RangeStatus` (STORY-074) from `packages/ui`; Track A imports them.

## Correct and delete (OD-036 to OD-039, added 23 Dec 2026)
PR ids, slots, dates and migration numbers are the team lead's. This is the order that the stories need. Design: `docs/design/contracts/CORRECTIONS.md`.
| Order | Story | Needs | Parts |
| --- | --- | --- | --- |
| 1 | STORY-113, v1 part: corrections are recorded with the reason | ADR-012 accepted | backend |
| 1 | From S5-B10: the list of values in a report, the page view and "See on report" for everyone (STORY-015 AC2, 3, 7; CD-Q10) | S5-B9, S5-A7 | web, Android |
| 2 | STORY-114 Correct a value in the charts | 113, S5-A11 (PR #125), the row above | core, web, Android, small backend change (AC11) |
| 2 | STORY-087 AC10 The corrections in the download | 113 (v1 part), the Android export fix (PR #155) | core, web, Android |
| 2 | STORY-114 AC15 The line "ask to remove" on the report page | S5-B9, STORY-109; before the first family build, together with 112 AC7 | web, Android |
| 2 | STORY-112 AC7 Removal on request: the page, its test, one rehearsal | 113 (v1 part) | devops |
| 3 | STORY-117 Auto-accept on | 108 with the wrong-sample and wrong-person cases (N1 to N5 and N7) fixed, 113 (v1 part), 114, the S5-A12 security findings | backend, two flows |
| v1.1 | STORY-113, v1.1 part: deleting and restoring are recorded | 113 v1 part | backend |
| v1.1 | STORY-081 Delete a report, Trash screen (S6-B5) | the row above, S5-B9 | core, web, Android |
| v1.1 | STORY-115 Delete one reading | 114, 081 | backend, core, web, Android |
| v1.1 | STORY-116 Look up what was changed | 113, 115 | core, web, Android |
| - | STORY-118 all values of a report; STORY-119 a report's date | the owner's yes | not v1 until then |

## Order (WIP: at most 2 feature PRs in build; one slot per track)
| Step | Slot 1 (Track A, plus S4-8) | Slot 2 (Track B, plus S4-9, S4-10 and the seams) |
| --- | --- | --- |
| 1 | S4-8 | S5-0a (small; starts now) |
| 2 | S5-A1 (needs S5-0a) | S4-9 |
| 3 | S5-A2 | S4-10 |
| 4 | S5-A3 | S5-0b (needs S4-9 and S4-10 merged) |
| 5 | S5-A4 | S5-B1 |
| 6 | S5-A5 | S5-B2 |
| 7 | S5-A6 (needs S5-0b) | S5-B3 |
| 8 | S5-A7 | S5-B4 |
| 9 | S5-A8 | S5-B5 |
| 10 | S5-A9 | S5-B6 (needs S5-A1) |
| 11 | S5-A10 (needs S4-8) | S5-B7 |
| 12 | S5-A11 (needs S5-A10, S5-B1, S5-B6, S5-B7) | S5-B8 |
| 12a | S5-A12 (added 23 Dec 2026; needs S5-A2, S5-A6, S5-A7, S5-A9 and the auto-accept floors, not S5-A11) | |
| 12b | | STORY-120 Home order (added 23 Dec 2026; needs S5-B8; also S5-A11 and PR #155 for the parts it places) |
| 13 | S6-A1 (v1.1) | S5-B9 |
| 14 | S6-A2 (v1.1) | S5-B10 (needs S5-A6, S5-A7, S5-A10): what correcting needs is v1 (OD-037, see "Correct and delete"); the rest is v1.1 |
| 15 | S6-A3 (v1.1) | S6-B1 (v1.1) |
| 16 | S6-A4 (v1.1) | S6-B2 (v1.1) |
| 17 | S6-A5 (v1.1) | S6-B3 (v1.1) |
| 18 | S6-A6 (v1.1) | S6-B4 (v1.1) |
| 19 | | S6-B5 (v1.1, OD-039, see "Correct and delete") |

A step starts when the PR before it in the same slot has merged or is approved and waiting on CI, and its "needs" have merged. A slot that
would wait for the other track takes its next PR with no unmerged dependency instead; the step numbers are an order, not dates.

## Migration timestamp ranges
Assigned in the planned global merge order (TL-8). If a PR merges out of this order, it renames its migration to the next free slot above
`main`'s newest before merge; `ci/migration-guard` (#25) fails the PR otherwise. S4-8 and S4-10 ranges are assumptions here; the team lead assigns them.

| PR | Range |
| --- | --- |
| S4-8 (assumed) | `20261221080000`-`20261221049999` |
| S4-10 (assumed) | `20261221050000`-`20261221059999` |
| S5-B2 | `20261222010000`-`20261222019999` |
| S5-A6 | `20261222020000`-`20261222029999` |
| S5-B3 | `20261222030000`-`20261222030499` (taken by #92 on renumbering, 21 Dec 2026) |
| S5-B4 | `20261222030500`-`20261222030999` (added 21 Dec 2026: the person choice is stored in the account) |
| S5-B5 | `20261222031000`-`20261222039999` (starts above #92's `20261222030000` and S5-B4, 21 Dec 2026) |
| S5-B6 | `20261222040000`-`20261222049999` |
| S5-A10 | `20261222050000`-`20261222059999` |
| slice 5 fixes | `20261222060000`-`20261222099999` |
| S6-B1 | `20261223010000`-`20261223019999` |
| S6-A4 | `20261223020000`-`20261223029999` |
| S6-B3 | `20261223030000`-`20261223039999` |
| S6-B4 | `20261223040000`-`20261223049999` |
| slice 6 fixes | `20261223050000`-`20261223099999` |

Every other PR has no migration. A PR that finds it needs one asks the team lead for a slot first.

## The PRs
Columns used in every table: **Stories and criteria**; **Needs** (PRs merged first); **Touches** (files or areas); **Migration**; **Security
at plan stage**; **Design sign-off before build**; **Blocked by** (owner questions O-n, team-lead decisions TL-n). Sizes: S, M, L.
Reviewers follow the review matrix in TEAM_LEAD.md; only additions are named.

### Seams (one writer for the shared files)
| PR | Stories and criteria | Needs | Touches | Migration | Security at plan stage | Design | Blocked by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **S5-0a** Code seams and logger (S) | STORY-096 AC1, 2, 5 (no `console.*` outside the logger, logger accepts only allowed fields, dependency deny-list) | nothing | `packages/core/src/index.ts` (adds `extraction/index.ts` and `insights/index.ts`, both empty), `packages/core/src/logger.ts`, `eslint.config.mjs`, `packages/i18n/src/index.ts` and the empty namespace files of both tracks, `e2e/support/seed-s5a.ts` and `seed-s5b.ts` (empty) | none | the logger's allowed-field list and the deny-list | none | none |
| **S5-0b** App shell seams (S) | STORY-096 AC4 (error boundary shows a generic message, logs a code only), AC6 (database errors reach clients as codes) | S5-0a, S4-9, S4-10 | `apps/web/src/router.ts`, `App.tsx`, `AppNav.tsx`, `HomeScreen.tsx` (both apps, the five slots), `apps/mobile/src/AppRoot.tsx`, `secure-screens.ts` (every new screen name of slices 5 and 6, so FLAG_SECURE covers them), `e2e/mobile/design-screens.yaml` (split so each track adds its own file; devops-release reviews) | none | the secure-screen list; the error mapping in the Edge Function handlers (`functions/_shared`) | none (no visible change) | TL-10 |

### Track A, slice 5
| PR | Stories and criteria | Needs | Touches | Migration | Security at plan stage | Design sign-off before build | Blocked by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **S5-A1** Marker matching and units (M) | STORY-016 AC1-6; STORY-017 AC1-6; STORY-018 AC1-4, 6 | S5-0a | `packages/core/src/extraction/{matching,units,context}.ts`, `packages/core/test/STORY-016..018.*` | none | none (pure core; clinical-data-specialist reviews) | none | none. Clinical, not owner: DICTIONARY_NOTES "D1" (vitamin D3 labels) keeps its review flag |
| **S5-A2** Parser, confidence and routing on text layers (L) | STORY-012 AC1-7; STORY-013 AC1-5, 7; STORY-016 AC7; STORY-017 AC7; STORY-018 AC5; STORY-015 AC4; STORY-096 AC3 (golden run with log capture) | S5-A1, `chore/s5-deps-pdf` | `extraction/{parse,confidence,route}.ts`, `extraction/thresholds.json` (null thresholds), `packages/core/test/golden/**` (harness over `fixtures/reports/*/expected.json`; PDF.js text layer in Node as a test-only adapter) | none | none (no I/O); confirm the log-capture test covers the golden run | none | O1 decides only the shipped thresholds |
| **S5-A3** Document engines on the web, active content removed (M) | STORY-001 AC9, 10 (SR-42: PDF.js without eval, in a same-origin worker); STORY-006 AC8 (SR-40: JavaScript, embedded files and launch actions stripped first) | S5-0a, `chore/s5-deps-pdf` | `apps/web/src/engines/**` (PdfInspector, PageRasteriser, PdfEditor, Hasher adapters), `apps/web/vite.config.ts`, `apps/web/public/_headers` (worker-src), `packages/core/test/golden/STORY-006.optimise-strip-active-content.test.ts` | none | **ADR-010 draft** (TL-11): engines, licences, versions verified with URL and date, CSP change, SR-40 and SR-42 | none | TL-11 |
| **S5-A4** Page removal and digital optimisation (M) | STORY-006 AC1, 3; STORY-007 AC1-5, 8; STORY-015 AC5 | S5-A2, S5-A3 | `extraction/{classify,removal,optimise,verify}.ts`, golden STORY-006 and STORY-007 files | none | none | none | none (removal thresholds come from golden runs; with none set, nothing is removed by signals, DOCUMENT_PIPELINE section 13) |
| **S5-A5** Document engines on Android (M-L) | no story criterion of its own: the ADR-010 Android adapters (text layer, page rendering, page removal, hashing, active-content stripping) that S5-A7 tests through STORY-001 and STORY-006 | S5-A3, ADR-010 accepted | `apps/mobile/modules/fhr-pdf/**` (Kotlin, own Gradle files) | none | ADR-010 Android section: native library licence, 16 KB page support, temp files in app-private storage, no content in logs | none | TL-11; O3 for device numbers only |
| **S5-A6** Add a report on the web (L) | STORY-001 AC2, 4, 5, 6, 7; STORY-006 AC5, 6, 9, 10; STORY-007 AC6; STORY-015 AC6; STORY-057 AC5; STORY-096 AC3 (upload flow) | S5-A4, S5-0b | `apps/web/src/upload/**`, `apps/web/src/pages/PageImage.tsx`, `packages/core/src/extraction/{upload-job,document}.ts`, `functions/create-upload/**` (body gains type, date, lab, doctor, page counts, labels, handwritten; size cap), `functions/complete-upload/**` if needed, `upload.json`, `AddReportFab` (web) | `20261222020000`+: `documents.labels` limited to the system list (TL-6) | **migration draft**; the new `create-upload` fields and their validation (no field value in any error), the cap value (TL-7), write order (pages and values while `uploading`, ADR-003 addendum M3), page text upload (OD-005), Blob URLs revoked | UP-1, UP-2, UP-5 to UP-9 (web) re-checked against OD-023 Standard sizes and the slice 4 shell; copy for "Not optimised", sizes before and after, the removed-pages note, a refused file (SR-40), no connection, viewer sees no upload control | TL-6, TL-7 |
| **S5-A7** Add a report on Android (M) | STORY-001 AC1, 3, 8; STORY-006 AC4; STORY-007 AC7 | S5-A5, S5-A6 | `apps/mobile/src/upload/**`, `apps/mobile/src/pages/PageImage.tsx`, `AddReportFab` (Android), `apps/mobile/app.config.ts` if the picker needs it | none | FLAG_SECURE on the upload screens, picked-file URIs copied to app-private storage and deleted at job end | UP-1, UP-2, UP-5 to UP-9 (Android), same checks as S5-A6, Calm and Standard | none |
| **S5-A8** Suggested type, date, person, lab and doctor (M) | STORY-008 AC1, 2, 3; STORY-011 AC1-7 | S5-A7 | `extraction/{doc-type,metadata}.ts`, `upload/**` confirm step (both apps), golden STORY-008 and STORY-011 files | none | patient-name matching stays on the device; no name in logs | UP-7 "suggested" marking; the "the report names someone else" notice (STORY-011 AC7) | none (A-Q12 date rule: clinical to confirm, not owner) |
| **S5-A9** Duplicates before saving (M) | STORY-009 AC1-4, 6; STORY-010 AC1, 2, 5 | S5-A8 | `extraction/duplicates.ts`, `upload/**` (both apps) | none | the duplicate read (hashes are health data: never logged; TL-5) | UP-7 warning in the neutral style (upload-and-share review, finding 3), "Skip" and "Save anyway" | TL-5 |
| **S5-A10** Edit and confirm, in the database (M) | STORY-059 cells 9-17, 19, 21 (documents and `lab_values`); STORY-060 #1-8, 17, 19, 21; STORY-070 AC4; STORY-014 AC6; STORY-008 AC5; STORY-015 AC1 | S4-8 | migration and pgTAP files only | `20261222050000`+: UPDATE policies with column-list grants on `documents` (type, date, lab, doctor, labels) and `lab_values` (value fields, `verification_status`), `verified_by` and `verified_at` set by trigger, `edit` and `confirm` log entries, the TL-4 check | **migration draft**; how these policies combine with S4-8's trash and restore policies; the full local db suite (`pnpm test:local db`) before push | none | TL-1, TL-4 |
| **S5-A11** Values to check (M-L) | STORY-014 AC1, 2, 3, 4, 5, 7, 8; STORY-013 AC8; STORY-096 AC3 (review flow) | S5-A7, S5-A10, S5-B1, S5-B6, S5-B7 | `apps/*/src/review/**`, `ValuesToCheckSlot` (both apps), `extraction/crop.ts`, `review.json` | none | the crop is made on the device from the stored page; nothing new leaves it | VR-1 to VR-4 ("Yes, it matches" and "No, change it"), the on-device AI label, an unreadable row, viewer read-only, the Home card, Calm | none |
| **S5-A12** Read the values and save them with the report (M) | STORY-108 AC1-15 | S5-A2, S5-A6, S5-A7, S5-A9 (#121), auto-accept floors (#120) | `packages/core/src/extraction/**`, `packages/core/src/pdf/**`, the upload job, `apps/*/src/upload/**` (ports and UP-9 lines), `upload.json` | none in this PR. A backend migration must merge first or with it: `document_pages.text_source` accepts `embedded_ocr` (STORY-108 AC5); the team lead assigns its slot | the insert goes only to our own backend, no value in a URL, log or error; the server gate has the last word on `auto_accepted`; plan in `docs/architecture/S5-A12-plan.md` | UP-7 and UP-9 lines, `docs/design/contracts/S5-A12.md` | A12-Q1 (types not read), in STORY-108 |

### Track A, slice 6
| PR | Stories and criteria | Needs | Touches | Migration | Security at plan stage | Design sign-off before build | Blocked by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **S6-A1** Scans and photos: OCR (L) **v1.1** | STORY-006 AC2, 7; STORY-021 AC3; STORY-010 AC3, 4 | S5-A9, `chore/s6-deps-ocr` | `apps/web/src/engines/ocr/**` (Tesseract.js worker, WASM and language data served from our origin), `apps/mobile/modules/fhr-ocr/**` (ML Kit text recognition), `_headers`, golden scan files | none | **ADR-010 addendum**: self-hosted OCR files and CSP, bundled or Play-services ML Kit (DOCUMENT_PIPELINE Q8, compliance), OCR text upload (OD-005) | UP-6 "Getting ready" while reading, "OCR not ready" state, "no values read" | O2 (only the size saving) |
| **S6-A2** Camera scan, several pages (M) **v1.1** | STORY-002 AC1-5 | S6-A1 | `apps/mobile/src/upload/scan/**`, `fhr-ocr` or a scanner module, `app.config.ts` | none | ML Kit Document Scanner through Play services; whether it needs the camera permission is UNVERIFIED; compliance for the data inventory | UP-3, UP-4 (the scanner's own screens, per the upload review), permission refused | O3 (timing only) |
| **S6-A3** Share to the app (M) **v1.1** | STORY-003 AC1-7 | S5-A7 | `apps/mobile/app.config.ts` (intent filters), `app/+native-intent.ts` (share only), `apps/mobile/src/upload/share/**` | none | exported intent filters, validating shared URIs, locked and signed-out handling (AC6, 7) | UP-10 | none |
| **S6-A4** Import many, resume after close (L) **v1.1** | STORY-004 AC1-6; STORY-005 AC1-6; STORY-009 AC5 | S6-A1 | `extraction/import-queue.ts`, `upload/import/**` (both apps), `functions/create-upload/**` (idempotency key) | `20261223020000`+: idempotency key for `create-upload` (STORY-005 AC3) | **migration draft**; the queue persisted on Android only, in app-private storage, wiped on sign-out (AC6); the web keeps nothing | UP-8 import many, the end summary, resume | none (A-Q5 settled in STORY-005 AC5: the web resumes with the tab open) |
| **S6-A5** Handwritten prescriptions (S) **v1.1** | STORY-020 AC1, 2, 4, 5, 6 | S6-A1 | `extraction/handwriting.ts`, `upload/**` confirm step | none | none | the "Handwritten" label and its suggestion switch | none (AC3 waits for STORY-052, TL-2) |
| **S6-A6** Gemini Nano suggestions (M) **v1.1** | STORY-019 AC1-8 | S5-A11 | `apps/mobile/modules/fhr-nano/**`, `extraction/nano.ts` | none | no network during processing (AC6), prompts stay on the device, the AICore model download in the data inventory (compliance) | the review label for AI suggestions (already in VR-2) | O3 (OD-018 phone for the real-device check) |

### Track B, slice 5
| PR | Stories and criteria | Needs | Touches | Migration | Security at plan stage | Design sign-off before build | Blocked by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **S5-B1** Disclaimer footer (S) | STORY-090 AC1, 3, 5 (AC3 is then tested on each value screen as it lands) | S5-0a | `packages/ui/src/DisclaimerFooter.tsx`, `disclaimer.json` | none | none (compliance-reviewer: the wording) | footer placement and the 200% wrap | compliance wording (not owner) |
| **S5-B2** Emergency card data and editing (M) | STORY-050 AC1-7 | S5-0a | migration, `insights/emergency-card.ts`, `apps/*/src/emergency/Edit*`, `emergency.json` | `20261222010000`+: `emergency_cards`, RLS per the matrix, one card per profile | **migration draft**; the contact's name and phone are a third person's data (compliance: DATA_INVENTORY) | EC-3 against OD-023; "Not recorded" | none |
| **S5-B3** Emergency card in two taps, with its offline copy (M) | STORY-051 AC1-5; STORY-073 AC5; STORY-080 AC3, 5 (the stored cards are wiped on sign-out and when the membership ends or the account is deleted) (STORY-051 AC2, 3 and STORY-080 AC3, 5 moved from slice 7, team lead, 20 Dec 2026: health data never stays on the phone after sign-out) | S5-B2, S5-0b | `apps/*/src/emergency/**`, `EmergencySlot`, Calm Home entry; on Android the encrypted local store of ADR-006 (expo-sqlite with SQLCipher, key in expo-secure-store), holding emergency cards only: the own card and cards of profiles the user manages (OD-007) | none | **Plan-stage security check required: health data stored on the device.** ADR-006 items to confirm: SQLCipher really active (`PRAGMA cipher_version`, else no cache), key generated on the device and never sent or logged, store excluded from Auto Backup, nothing else cached (OD-007), a corrupted entry shows "Not available offline", the wipe on sign-out and when a membership ends (store, key and any file deleted before the sign-in screen shows; STORY-080 AC3, 5, in this PR); compliance: DATA_INVENTORY entry for the on-device copy. FLAG_SECURE; the CONSENT.md C7 text | EC-1, EC-2, EC-4, Calm entry; the "Last updated <date>", "Available when online" and "Not available offline yet" states | none |
| **S5-B4** "Whose reports?" person choice (S) | STORY-058 profile-switcher tests (`apps/*/test/STORY-058.profile-switcher.test.tsx`) | S5-0b | `apps/*/src/person/**`, `person.json` | none | the web keeps the chosen profile id in browser storage: confirm that is not a "record" under OD-007 | CM-4 sheet, hidden with one person | none |
| **S5-B5** Disclaimer step and About (S) | STORY-090 AC2, 4 | S5-B1, S5-0b (after S4-9, S4-10) | `apps/*/src/disclaimer/**`, the first-run flow hook-in, Settings and About rows | `20261222030000`+: acknowledgement time (column or consent record, the backend-engineer's call) | **migration draft** | the onboarding step (`docs/design/mobile/consent.md`) re-checked against OD-023 | none |
| **S5-B6** Chart data, range status, display unit (M) | STORY-013 AC6; STORY-074 AC1-5; STORY-094 AC1, 3, 4, 5; STORY-026 AC1, 2, 3, 5, 7; STORY-027 AC3-7; STORY-016 AC8; STORY-083 AC8 | S5-A1 | migration, `insights/{series,status,display-unit}.ts`, `packages/ui/src/RangeStatus.tsx` | `20261222040000`+: chart read (a SECURITY INVOKER view or function, so RLS and hidden profiles apply; `auto_accepted` and `confirmed` only; returns `source_deleted`) | **migration draft** | `RangeStatus` icons and words; the "no range on report" marker shape (trends review, finding 1) | O5 |
| **S5-B7** Trends (M-L) | STORY-026 AC4, 6, 8; STORY-027 AC1, 2; STORY-094 AC2; STORY-084 AC1, 3, 5 | S5-B6, S5-B4, S5-B1, `chore/s5-deps-chart` | `apps/*/src/trends/**`, Calm Trends tab, `trends.json` | `20261222070000_slice5_trends_counts.sql` (`trends_counts`; from the slice 5 fixes range, merged with #105) | **ADR-011 draft** (TL-12): licence, no network | TR-1 to TR-4 against OD-023, the series limit, mixed units (A-Q13 working interpretation A), Calm | TL-12 |
| **S5-B8** Health summary (M) | STORY-028 AC1-7 | S5-B6, S5-B4 | `insights/summary.ts`, `apps/*/src/summary/**`, `SummarySlot` | none | none | the Home summary region in Standard and Calm; the summary value type token | the key-marker list (A-Q14, clinical-data-specialist, not owner) |
| **S5-B9** Reports: timeline and the document screen (M) | STORY-025 AC1-6; STORY-057 AC6; STORY-071 AC3 | S5-B4 | `insights/timeline.ts`, `apps/*/src/reports/**` (DF-1 timeline, DF-3), `reports.json` | none (plain reads through RLS) | none | DF-1 (the full year-grouped list, paged), DF-3 "Added by", deleted-document entries in Activity | none |
| **S5-B10** Report page and "See on report" (M) **v1.1** | STORY-028 AC8; STORY-008 AC4; STORY-059 edit controls for report details. Moved to v1 on 23 Dec 2026: the list of values, the page view, STORY-015 AC2, 3 and 7 ("See on report"), STORY-084 AC2 and the edit controls for values | S5-B9, S5-A7, S5-A10 | `apps/*/src/reports/**` (DF-4, edit details), links from `trends/**` and `summary/**` | none | uses `sign-download` (logged `view`, STORY-070 AC2) | DF-4 with the highlighted row, "Bigger" and "Smaller"; edit details per role | none |

### Track B, slice 6
| PR | Stories and criteria | Needs | Touches | Migration | Security at plan stage | Design sign-off before build | Blocked by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **S6-B1** Doctor Mode (L) **v1.1** | STORY-029 AC1-6; STORY-030 AC1-8; STORY-073 AC2; STORY-070 AC3; STORY-084 AC4 (Doctor Mode part) | S5-B7, S5-B8, S5-B10 | `insights/doctor.ts`, `apps/*/src/doctor/**`, `ShowDoctorSlot`, Calm "Show Doctor", `doctor.json` | `20261223010000`+: the ids-only `view` entry when Doctor Mode opens | **migration draft**; one person only on every Doctor Mode screen | DM-1 to DM-3 against OD-023, DM-1 at 1.3x font (doctor-mode review, finding 3), system Back | none |
| **S6-B2** Leaving Doctor Mode (S) **v1.1** | STORY-029 AC8-10; STORY-078 AC8-12 | S6-B1 | `apps/*/src/doctor/**`, `packages/core/src/app-lock.ts` only through its existing API | none | the OD-004 exit and the 10-minute idle on both platforms | exit copy | O4 |
| **S6-B3** Search (M) **v1.1** | STORY-021 AC1, 2, 4-7; STORY-022 AC1-7 | S5-B9 | migration, `insights/search.ts`, `reports/**` search box | `20261223030000`+: search function (SECURITY INVOKER) and its index over `document_pages.text` | **migration draft**; whether `pg_trgm` is available on the free plan and the index size against 0.5 GB are UNVERIFIED and must be checked; search terms never logged (AC7) | DF-1 search, no results | none |
| **S6-B4** Filters and chips (M) **v1.1** | STORY-023 AC1-10; STORY-024 AC1-5 | S6-B3 | migration (extends S6-B3's function), `insights/filters.ts`, `reports/**` | `20261223040000`+ | **migration draft** | DF-2 sheet, chips | O5 (AC4), TL-6 (AC9, 10) |
| **S6-B5** Trash screen (M) **v1.1 (OD-039)** | STORY-081 AC1-8; STORY-096 AC3 (trash flow) | S5-B9, S4-8 (TL-1) | `apps/*/src/trash/**`, the More row, `trash.json` | none (S4-8 owns the backend) | none new | **SC-1 Trash needs a full spec and review** (secondary-screens review: placement only) | TL-1 |

## Not placed by this plan
Proposed for slice 7 (TL-2; v1.1 per OD-026): STORY-031, 032, 052, 053, 054, 055, 075, 076, 077, 079; STORY-080 AC1, 2, 4, 6; STORY-029 AC7; STORY-020 AC3;
STORY-083 AC5, 6; STORY-084 AC4 (visit summary part); STORY-096 AC3 for the export flow. Each new UI PR above still runs axe on its own routes
and keeps 48 dp targets, as the slice 2 to 4 PRs do.

## Team lead decisions, 21 Dec 2026 (plan-ahead for S5-B4, S5-A8, S5-B6, S5-A10)
- **S5-B4 stores the person choice in the account**, as the reviewed web addendum and calm-mode rulings say, and not in browser or
  device storage. That needs a migration (range above). It follows the `ui_mode` pattern (`20261220180000_slice4_ui_mode.sql`):
  clients cannot write `accounts`, so one setter function acts on the caller's own row only, and it accepts only a profile the
  caller can see. pgTAP covers it. The "person gone" message is one nameless string (security plan note: the app cannot know a hidden
  person's name after a reload without storing names). The plan row's "none" for migration and "browser storage" for security are superseded.
- **S5-B6 rounding** (STORY-094 AC1, "rounded as the dictionary specifies"): `dictionary-v0.json` has no rounding rule yet.
  The clinical-data-specialist adds a per-marker display precision before S5-B6 builds. Until then that criterion is held, not
  guessed.
- **S5-B6 shared UI tests:** `packages/ui` has no React test setup. The STORY-074 status rules get a shared spec in `packages/ui`,
  and the markup tests live in `apps/web/test` and `apps/mobile/test`, with the story id in every name.
- **S5-B6 (security plan note D1, D2):** chart data returns nothing for a profile without live consent (a child waiting for
  approval, an adult whose consent is withdrawn), also to the owner and the creator. Chart data is read through a SECURITY INVOKER
  function called by POST, not a view read with a GET, so marker codes stay out of URLs.
- **S5-A10 (security plan note):** clients cannot change `labels` or `is_handwritten`. The server switch for auto-accepted values
  (threat model P-M1) is built in this migration. A rejection is logged as `confirm`.
- **S5-A10:** the qa-lead's recommendations in `docs/testing/s5/S5-A10.md` on editing trashed or purging documents, status
  transitions, `labels` and `taken_on` stand, unless the security plan note `docs/security/S5-A10-plan.md` says otherwise.
- **S5-A8 fixtures:** the clinical-data-specialist adds synthetic fixtures with type "other" and with three different dates.
