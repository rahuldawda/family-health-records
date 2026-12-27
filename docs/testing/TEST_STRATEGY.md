# Test strategy

Owner: qa-lead. Status: discovery approved by the owner 19 Dec 2026; decisions cited as OD-xxx (docs/OWNER_DECISIONS.md). Executors: android-qa,
web-qa, backend-engineer, document-processing-engineer. CI wiring: devops-release (`docs/CI.md`).

Items marked (OPEN) are not decided. Items marked (UNVERIFIED) rest on a fact I could not
confirm from an official page on 19 Dec 2026; each has a spike that settles it in slice 1.

## 1. Principles (each with its reason)
1. Meaningful tests over coverage numbers. Reason: a coverage figure can be met by tests that
   never fail; a health app needs tests that fail when the feature breaks (CLAUDE.md, qa-lead role).
2. Acceptance tests are written from the story's acceptance criteria before any code, and
   named with the story ID (`STORY-xxx`). Reason: CLAUDE.md "Done means" requires the ID in test names.
3. Synthetic data only. Reason: the repository is public and holds no real health data.
4. Every level that touches health data must also prove it leaks nothing (logs, URLs, caches).
   Reason: PRD cross-cutting rule "no health data in logs".

## 2. Test levels

| Level | Tool | Where (paths per baseline) | Covers | Runs against |
| --- | --- | --- | --- | --- |
| Unit | Vitest | `packages/<pkg>/test/STORY-xxx.<topic>.test.ts`, `apps/<app>/test/STORY-xxx.<topic>.test.ts(x)` | Pure logic: unit conversion, flag logic, parser, confidence model, dictionary matching (HDL/LDL/total never merge; D2/D3, free T3/T4 stay apart), duplicate rules, trend series building, i18n key coverage | No I/O |
| Integration | Vitest + local Supabase (and local storage stub) | same folders, topic suffix `.int` | Client modules against real local Postgres/Auth/Storage: invite redemption, upload routing R2 to B2 at the threshold (stub providers), trash and "source deleted" label, offline cache wipe logic, search and filters over seeded data | Local Supabase, synthetic seed |
| Database (pgTAP) | `supabase test db` | `backend/supabase/tests/STORY-xxx_<topic>.test.sql` | RLS and constraints, section 3 | Local Supabase |
| Edge Function contract | Vitest (Deno-compatible runner chosen by backend-engineer) | `backend/supabase/functions/tests/STORY-xxx.<topic>.test.ts` | Request/response schema, status codes, membership check, signed-URL lifetime <= 5 minutes, opaque UUID keys, invite single use and 7-day expiry, leave-approval and deletion flows, no health data in responses or logs | Local Supabase + function server |
| UI, Android | Maestro on API 36 emulator | `e2e/mobile/STORY-xxx-<topic>.yaml` | Section 5 | Emulator, synthetic seed |
| UI, web | Playwright, Chromium + Firefox + WebKit, 360/768/1280 px | `e2e/web/STORY-xxx-<topic>.spec.ts` | Section 5 | Local Supabase, built web app |
| Accessibility | axe, Android Accessibility Scanner, TalkBack, 200% scaling | inside the UI suites, plus a manual checklist | Section 6 | As UI |
| Security | Section 7 | CI jobs + tests | Section 7 | As noted |
| Extraction golden | Vitest driver | `packages/core/test/golden/` driven by `fixtures/reports/*/expected.json` | Section 8 | Synthetic fixtures |
| PDF page removal | Vitest + device-side runner | `packages/core/test/golden/` (logic) and Maestro (on device) | Section 9 | Synthetic fixtures |
| Backup restore | Scripted CI job | `ops/` scripts, tests in `ops/test/` (devops-release) | Section 10 | Test B2 bucket or local stand-in |

### Test-name rule
Every test title starts with its story ID, e.g. `STORY-023 viewer cannot insert document`.
A Vitest/pgTAP/Playwright/Maestro file with no story ID is rejected in review by qa-lead.
Reason: traceability from `docs/stories/TRACEABILITY.md` to evidence.

## 3. pgTAP: the role matrix (REQ-023)
Requirement: every cell of the PRD matrix is tested in BOTH directions (allowed succeeds, denied
fails), using real `auth.users` fixtures and `set local role authenticated` with JWT claims, not
the service role. Reason: REQ-023 says "pgTAP tests for every cell"; a denied-only or allowed-only
test hides over- or under-permissioning.

Matrix to generate (4 roles x actions x target profile):
- Roles: owner, caregiver, member, viewer. Targets: own profile, another profile in the group,
  a profile in ANOTHER group, a managed profile with no login.
- Actions: view profile and its documents/values; upload; edit; confirm values; delete to trash;
  restore from trash (any / own uploads / someone else's upload); invite; remove member; approve
  leaving; change role.
- Expected result for each cell is written in a table-driven file derived from `docs/PRD.md`; the
  test generator and the PRD table are reviewed together so they cannot drift.
- Extra negative cells: non-member sees nothing (every table); expired, used or wrong-token invite
  fails; no sign-up without invite (REQ-034); viewer cannot write any table; member cannot write
  to another member's profile; `activity_log` is append-only for non-admin roles; `lab_values`
  keep their confirmed rows after document delete (REQ-032); storage object keys never reveal
  names; every `documents` row has `encryption_version`.
- Each table must have RLS enabled: a pgTAP test lists all `public` tables and fails if any lacks
  RLS (catches a forgotten table).
- Run command (documented source): `supabase test db` runs pgTAP against the local database
  (https://supabase.com/docs/guides/local-development/cli/testing-and-linting , accessed 19 Dec 2026);
  CI sequence is `supabase start` or `db start`, then `supabase test db`
  (https://supabase.com/docs/guides/deployment/ci/testing , accessed 19 Dec 2026).

## 4. Edge Function contract tests
- One test file per function per story. Assert schema of every success and error response, auth
  required, a request for a row the caller's RLS does not return (non-member, another group, signed download) answers 404; 403 only for a role-denied action on a row the caller can see (e.g. viewer uploading to a visible profile), signed URL expiry <= 5 minutes, keys are UUIDs,
  routing picks R2 below the threshold and B2 above it (threshold ~9 GB, stubbed usage), rate
  limit behaviour if the security ADR adds one.
- Providers (R2, B2) are stubbed in CI. Real provider calls happen only in the nightly/monthly
  jobs against dedicated test buckets (devops-release; if that needs new buckets, escalate to the owner).

## 5. UI tests

### 5.1 Android (Maestro, API 36 emulator), owner: android-qa
- Devices: 360 dp phone at font scale 1.3, and a large phone (android-qa role).
- Flows: sign-in (stand-in Google provider in CI, see section 5.3), invite redemption, consent, family
  setup, Calm Mode, upload, share-from-WhatsApp intent (REQ-002), bulk import with resume after
  process death (REQ-003), value review, filters and chips, trends, Doctor Mode, emergency card in
  flight mode (REQ-019, REQ-030), app lock after 5 minutes in background (REQ-029), cache wiped on
  sign-out, permission denial, update check against a mock release endpoint (REQ-036).
- Seed from synthetic fixtures only.
- The pseudo-locale Maestro flow runs with en-XA as the emulator's system locale, set and reset by `scripts/ci/run-maestro.sh`; it proves that the app follows the system locale. Per-app locale switching (Android `LocaleManager`) is a separate behaviour and gets its own flow when Hindi ships in v1.1 (not before).
- (UNVERIFIED) Maestro on a local API 36 emulator. Maestro's install page says supported levels are
  29, 30, 31, 33, 34 and "API 35 and 36 support is arriving in Q2 2026"
  (https://docs.maestro.dev/getting-started/installing-maestro , accessed 19 Dec 2026; that page may be stale);
  a Maestro blog post says Maestro Cloud (paid, not allowed) runs API 35 and 36
  (https://maestro.dev/blog/android-15-and-16-on-maestro-cloud , accessed 19 Dec 2026); the Android
  platform page names no API levels (https://docs.maestro.dev/get-started/supported-platform/android , accessed 19 Dec 2026).
  Spike in slice 1: run one Maestro flow on an API 36 emulator in CI. Decided fallback (OD-017, decided 19 Dec 2026): if Maestro cannot drive API 36, run Maestro on API 34
  (listed as supported) while the app still builds and targets API 36; API 36 keeps the install/launch smoke and
  the Accessibility Scanner pass.
- (UNVERIFIED) The emulator also needs KVM on the runner. See section 12.

### 5.2 Web (Playwright), owner: web-qa
- Projects: Chromium, Firefox, WebKit, each at 360, 768 and 1280 px wide. Install with
  `npx playwright install --with-deps`; CI uses `--shard=<i>/<n>` for parallel jobs and a global
  timeout (https://playwright.dev/docs/ci , accessed 19 Dec 2026).
- Same flows as Android where the feature exists on web, plus: account-deletion page reachable
  and data download (REQ-035), privacy policy and disclaimer pages, keyboard-only runs of key
  flows, 200% zoom, printable visit summary on A4 (REQ-018, via print emulation and PDF page-size assertion).
- Runs against local Supabase seeded with synthetic fixtures, never against production (web-qa role).

### 5.3 Google sign-in test (REQ-033, OD-019, decided 19 Dec 2026)
- In CI the sign-in flow runs against a stand-in OAuth/OIDC provider (local to the test stack) that issues ID
  tokens the local Supabase accepts. Reason: a real Google account cannot be driven safely or reliably from CI.
- Each release the owner signs in with the real test Google account (OD-018) on the release APK and records the
  result (RELEASE_GATES G17). The stand-in test proves our code path; only the manual check proves the real Google configuration.
- Also covered here: invite redemption order (consent first, then account), no sign-up without invite, a signed-in
  member cannot redeem a second invite.

## 6. Accessibility (REQ-028: WCAG 2.2 AA, passes the Android accessibility scanner and axe)
| Check | Tool | Automated? | Gate use |
| --- | --- | --- | --- |
| axe on every web page and key state, at all 3 viewports | `@axe-core/playwright` `AxeBuilder`, tags `wcag2a, wcag2aa, wcag21a, wcag21aa` plus `wcag22aa` | Yes | Zero violations; known issues only via a dated, issue-linked allow-list |
| Target size, contrast, labels on Android | Android Accessibility Scanner (checks content labels, touch target size, text and image contrast) | NO: Google documents only an on-device manual workflow and says it is not a replacement for manual testing (https://support.google.com/accessibility/android/answer/6376570 , accessed 19 Dec 2026) | Manual pass on a Play-enabled emulator or phone at each release, results recorded in the release evidence; zero open findings. Automatable approximation: Maestro assertions for 48 dp targets and labels, and Android's built-in accessibility checks via Espresso/ATF if the team lead accepts a native test (OPEN, not verified) |
| TalkBack walkthrough | Manual script per key flow (sign-in, review value, trends, Doctor Mode, emergency card) | No | Run before each release by android-qa on an emulator or phone; recorded |
| Font scale 1.3 and 200% (web zoom / Android largest font and display size) | Maestro at scale 1.3; Playwright at 200% zoom | Yes | No truncated or overlapping text on key screens (screenshot assertions plus text visibility) |
| High/low/in-range shown by icon, colour and words | UI tests assert all three cues present, and a greyscale snapshot test | Yes | Required |
| 48 dp targets | Maestro bounds assertion; axe `target-size` (web) | Yes | Required |

Reason for the 2.2 caveat: axe's rule list tags only one rule `wcag22aa` (target-size), and the
WCAG 2.2 section is described as disabled by default (https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md ,
accessed 19 Dec 2026), so web-qa must enable it explicitly and cover the remaining 2.2 criteria
(focus not obscured, dragging alternatives, consistent help, accessible authentication) with
manual checks. Playwright's docs also say automated checks cannot detect all WCAG violations and
recommend manual assessment (https://playwright.dev/docs/accessibility-testing , accessed 19 Dec 2026).
So "passes axe" is necessary, not sufficient; the manual checklist is a release gate.

## 7. Security checks
Owner: security-engineer defines; qa-lead makes them gates. Specific scanner products are
(OPEN) until security-engineer's THREAT_MODEL names them (and each is confirmed free for a public repo).
- Secret scanning: GitHub push protection and a secret-scanning CI step; fail on any finding.
- Dependency audit (lockfile) and licence check; SBOM generated on tag.
- Static analysis on TypeScript and Kotlin modules.
- Web: CSP header present, no tokens in URLs, no `eval`, cookies/storage hygiene, account-deletion page reachable.
- Logs: a test that runs seeded flows with log capture and asserts no marker name, value, name,
  email or file name appears (canary strings in fixtures). Applies to app, Edge Functions and CI logs.
- Storage: unauthenticated and cross-group requests for objects get 404 (not 403); signed URL expires
  after 5 minutes (time-travelled in test); object keys contain no readable data.
- Android: `allowBackup` off or justified, no cleartext traffic, exported components minimal,
  share-target accepts only expected MIME types, cache file wiped on sign-out (REQ-030),
  APK contains no secrets (grep for known secret names/patterns).
- RLS bypass attempts: pgTAP negative cells (section 3) plus direct PostgREST calls with a
  viewer token in contract tests.
- Backup security: dump is encrypted before upload (test opens the artefact and fails if plaintext
  SQL is present); no key or identity in the repo or logs (restore options: section 10).
- Severity: security-engineer rates findings critical/high/medium/low; open critical or high blocks release (RELEASE_GATES).

## 8. Extraction golden tests (REQ-008, REQ-009, REQ-010)
- Inputs: `fixtures/reports/*` (at least 20 synthetic reports, from clinical-data-specialist),
  each with `expected.json`. Real reports in `private-fixtures/` are never read by CI.
- The driver runs the on-device pipeline code (text layer, OCR output fixtures, parser, dictionary,
  confidence model) in Node and compares with `expected.json`.
- Metrics per field, per fixture and in total: precision and recall, for: marker (canonical code),
  value, unit, reference range, flag, page number, plus document-level fields (date, lab, doctor, type).
  Definition: a value counts correct only if marker, value, unit and page all match.
  - Precision = correct extracted / all extracted. Recall = correct extracted / all expected.
  - Additional safety metric: wrong-but-confident rate = values AUTO-ACCEPTED (above the
    confidence threshold, so charted without review) that are wrong / all auto-accepted.
    Reason: a wrong auto-accepted value is the harmful failure; a missed value just goes to review.
  - Never-merge assertions: HDL/LDL/total cholesterol, D2/D3, free T3/T4 each produce distinct codes.
  - Decoy assertions: graph and summary pages that look like values but are not (and the reverse)
    are kept (only blank pages are removed, OD-041).
- Report: a table per field is printed and attached as a CI artefact. No fixture content in logs
  beyond fixture IDs (they are synthetic, but the habit matters).
- Thresholds: confidence thresholds live in ONE file, `packages/core/src/extraction/thresholds.json`
  (baseline). Changing it requires document-processing-engineer and clinical-data-specialist review.
- Accuracy floor (process decided in OD-006, 19 Dec 2026; the NUMBERS are not set yet and are proposed after the first golden run):
  1. Run the golden suite once on the first working parser (slice 5) and record per-field precision,
     recall and wrong-but-confident rate in `docs/testing/golden-baseline.md`.
  2. clinical-data-specialist and document-processing-engineer propose a floor per field from that
     baseline, with a stricter floor for the wrong-but-confident rate (target: no wrong value
     auto-accepted in the fixture set), and say why.
  3. The owner approves the proposed numbers (OD-006: floors only ever raised); qa-lead writes them into `golden-floor.json`, which is added to
     `.claude/protected-tests.txt` via the team lead.
  4. Afterwards the floor only ratchets up, never down, without owner approval.
  Reason: a floor chosen before measuring is either arbitrary or meaningless; 20 fixtures is a small
  sample, so the baseline report must show counts (e.g. 37/40) rather than only percentages.
- Gemini Nano (REQ-010): never in CI (no device model). Tested as an interface: a fake provider returns
  structured output; test asserts that every AI suggestion lands as pending review, that malformed
  output is discarded, and that the parser alone passes the golden suite with the provider off.
  Real-device Nano behaviour is a manual check on one supported phone before release (OD-018, decided 19 Dec 2026: the
  owner provides one Gemini Nano phone; which model qualifies is checked in slice 5).

## 9. PDF page-removal tests (REQ-004)
- Rule under test: no page that holds lab values is removed; provably blank pages are removed;
  graph and summary pages stay (OD-041); removed page count recorded.
- Cases (fixtures from clinical-data-specialist): blank page; near-blank page with a scanner
  speck; page with only a graph; summary page with no values; SUMMARY-LOOKING PAGES THAT HOLD VALUES
  (e.g. "Summary of results" tables, "Key findings" boxes with numbers, graph pages with a value
  table beneath); a page with a header only; a rotated scan; a mixed 5-page document.
- Asserts: kept page set equals expected; removed count matches; a "false removal" (a page with
  expected values dropped) is a hard failure, any "missed removal" is a soft metric; text layer
  still extracts after optimisation; file opens; before/after sizes shown.
- Rule of thumb for ambiguity: when the classifier is unsure the page is KEPT. Test asserts this on
  borderline fixtures. Reason: losing a value page is unrecoverable (only the optimised copy is kept),
  an extra page costs a few KB.
- Zero tolerance: false removals on the fixture set must be 0 to release. This number follows
  directly from REQ-004 ("no page holding lab values is removed"), so it is not a tuned floor.

## 10. Backup and restore test (backups nightly; restore monthly)
- Nightly (ADR-008 job names apply; scripts in `ops/`, tests in `ops/test/STORY-xxx.<topic>.test.ts`):
  `pg_dump` piped into age (plaintext never written to disk), object `db-YYYY-MM-DD.dump.age`, upload to
  B2 `db-backups`, 7-day lifecycle. Tests assert: object exists, size above a minimum, ciphertext (no SQL
  header), retention rule exists.
- Monthly restore test (OD-001, decided 19 Dec 2026): the CI job takes a fresh dump, encrypts it with a throwaway
  key generated inside the job, decrypts it, restores it into a throwaway local Postgres and checks ONLY by
  exit code: every table row count > 0 and the migration table equals `main`'s. It prints PASS or FAIL and
  nothing else: no pgTAP run against restored data, no canary row, no counts in logs (the repository is public, so
  Actions logs are public). No decryption key for stored dumps lives in CI.
  Limit, stated honestly: this proves the dump-encrypt-decrypt-restore path works, not that a stored production
  dump is readable with the real key. The owner therefore restores a real stored dump by hand every quarter (OD-001).
- Retention and deletion: B2 lifecycle (hide after 5 days, delete 1 day later, rules run daily) means every
  dump is gone at most 7 days after upload; an account's live data is purged within 23 days of the request, so
  everything, backups included, is gone within 30 days (REQ-035). Test asserts the lifecycle values are present.
  Confirmation is shown at request time with the completion date, in the app and on the web (OD-012, decided
  19 Dec 2026); there is no email promise. Test asserts the completion date is shown.
- Missed-run detection (GitHub disables scheduled workflows after 60 days of repo inactivity, PRD limits
  section) is devops-release's ADR; the test need only exercise the freshness check (newest backup less than 36
  hours old) by simulating a stale backup. (Mechanism decided in OD-002, 19 Dec 2026: a free Cloudflare Worker cron checks heartbeats via `ops-status`, opens a GitHub issue and re-enables disabled workflows; test: stale-heartbeat simulation opens an issue.)

## 11. Cadence: what runs when

| Trigger | Runs |
| --- | --- |
| Every PR (budget 20 min wall clock) | Install (frozen lockfile), lint, type check, unit, integration, pgTAP, Edge Function contract, extraction golden, PDF page-removal, Playwright (Chromium all viewports; Firefox and WebKit at 360 and 1280 sharded), axe, Android emulator + Maestro PR-smoke subset, security gates (secret scan, dependency audit, static analysis), protected-test integrity check |
| Merge to `main` | Everything above plus full Maestro suite, full Playwright matrix (3 browsers x 3 viewports), signed release APK artefact, web preview deploy |
| Release (started by hand from `main`, no tag trigger) | Everything on main, then release gates (RELEASE_GATES.md), APK SHA-256, SBOM, update-check verification (E2E against a local mock of the GitHub latest-release endpoint; then, after the owner publishes, a manual post-publish smoke check, because the API excludes drafts and prereleases), manual accessibility checklist, restore test freshness check |
| Nightly | DB backup + backup verification, full e2e on main (quarantine re-run report), dependency audit with fresh advisories |
| Daily | Keep-alive and storage-usage (alert at 70%) jobs; freshness check |
| Quarterly | Owner restores a real stored dump by hand (OD-001); owner exports the family's data to an offline drive (OD-003); these are owner tasks, evidenced by a dated note |
| Monthly | Automated backup restore test; manual TalkBack and Accessibility Scanner pass if no release happened; review quarantined tests; review the golden baseline for drift |

Reason for the PR/main split: the PR budget is 20 minutes (devops-release role); full browser x
viewport x emulator matrices cost more than that, so the PR runs a fast representative subset and
`main` runs everything. A regression escaping the subset is caught on merge, before any tag.

## 12. The 20-minute PR budget and job layout
Facts (accessed 19 Dec 2026):
- Standard GitHub-hosted runners are free for public repositories
  (https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions).
  The page states no cap on minutes; concurrency limits are on a separate "Actions limits" page that I did not
  verify (UNVERIFIED), and the plan has to allow the parallel jobs below.
- `ubuntu-latest` for public repositories is 4 vCPU, 16 GB RAM, 14 GB SSD
  (https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
- Hardware acceleration (KVM) for the Android emulator on 2-vCPU Linux runners was announced 2 Apr 2024; it
  needs a udev rule step to grant KVM access, then an emulator action such as
  `reactivecircus/android-emulator-runner`
  (https://blog.github.com/changelog/2024-04-02-github-actions-hardware-accelerated-android-virtualization-now-available/).
  The post does not say whether it applies to the standard public-repo runner or whether it is free; the emulator
  action's README says it is free for public repositories (via search result, not fetched in full). (UNVERIFIED
  for our runner type: devops-release proves it in the slice 1 skeleton and reports the actual boot time.)

Proposed parallel jobs (wall clock is the longest job, not the sum). Timings are my ESTIMATES, not
measurements; slice 1 measures them and this table is then corrected.

| Job | Contents | Estimate |
| --- | --- | --- |
| `lint-types` | install, lint, type check | 3-4 min |
| `unit` | Vitest unit + integration | 3-4 min |
| `golden` | extraction golden, PDF page removal | 2-4 min |
| `db` | `supabase start`, migrations, pgTAP | 5-7 min |
| `functions` | Edge Function contract tests (needs local Supabase too, may share the `db` stack) | 3-5 min |
| `web-e2e` (matrix: 3 browser jobs, each sharded) | build web, Playwright | 8-12 min |
| `android` | build APK (Gradle and pnpm caches), boot emulator from cached snapshot, Maestro PR-smoke subset; if devops-release splits build and emulator into steps or sub-jobs they stay inside the `android` check | 16-22 min total (cold cache is worse) |
| `security` | secret scan, audit, static analysis, protected-test check | 3-5 min |

The `android` job (build then emulator) is the long pole (about 16-22 min by estimate). Job names follow ADR-008: `lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`. Ways to meet 20 min:
1. Cache aggressively (Gradle, pnpm store, Turborepo remote or Actions cache, AVD snapshot). Build only
   when `apps/mobile`, `modules/`, `packages/*` or lockfile changed (path filter); otherwise reuse the last
   main APK and run only Maestro flows (and report "reused build <sha>").
2. Keep the PR Maestro set to a smoke subset (tag `pr-smoke`: launch, sign-in stub, upload, review, Calm Mode,
   offline); full suite on main and nightly.
3. Make the emulator job start in parallel with the db job and use a local mock/fixture backend for
   smoke flows where the flow does not need the database.
If after the slice 1 measurement the emulator path still exceeds 20 minutes, it escalates to the team lead
(options: run emulator only on main and nightly and label PRs "emulator pending"; split into a required
fast check plus a required-before-merge-to-main check; or raise the PR budget). Recommendation: smoke subset
plus path filters. No option here needs a paid service. Escalate if the free runner cannot provide KVM.

## 13. Test data rules
- Synthetic only: generated by `fixtures/generator/` with a fixed seed so fixtures are reproducible.
  Names, IDs, labs and doctors are invented; no real lab letterheads or logos (compliance-reviewer to
  confirm no trademark issue).
- `private-fixtures/` is gitignored, read-only, local-only; CI never mounts or reads it; a CI check
  fails if any path under it is tracked or if a file is added to `fixtures/` without a `synthetic: true` marker
  in its `expected.json`.
- Canary strings in fixtures (e.g. a recognisable fake patient name) let log tests detect leaks.
- Test accounts exist only in local Supabase (CI) or the second free Supabase project used as staging (OD-018,
  decided 19 Dec 2026); never in production. The owner provides one test Google account for the manual check below.
- Tests never assert on production URLs, keys or buckets.
- A date that a test compares with the real clock is written from the run (`now() + interval '7 days'`), never as a fixed day; a fixed day is only for calls that are given a fixed clock too. Two database tests went red by
  themselves on 26 Dec 2026, 10:00 UTC, because their invites expired then (nightly 52018224011). To look for more: move every date in a copy of the tests back by 40 or 365 days and run the copy.

## 14. Flake policy
- A flaky test is a bug. No blanket retry-until-green. Playwright and Maestro retries are 0 on PRs; at
  most one retry on main/nightly and every retried pass is reported as "flaky" and counted.
- **A failed test is never retried on PRs. The only exceptions are these Maestro infrastructure retries** (rules:
  `scripts/ci/maestro-start-failure.sh`; unclear means no retry; a new one needs the qa-lead):
  - *Never started:* the flow ran under 10 s, and there is no JUnit file, or its failure has no reason, or the app
    was not in front.
  - *Connection lost:* exit below 124, this attempt's log shows gRPC UNAVAILABLE from an adb transport error, and
    no JUnit failure that reads as an assertion.
  - *Driver did not start up:* exit 1 to 123, no JUnit file, and this attempt's output names
    `maestro.MaestroDriverStartupException`.

  Each runs a flow once more at most, and the three share a budget of 3 per `run-maestro.sh`
  run (one emulator boot). Each is recorded as a warning
  annotation (read by the flake ledger), in `start-retries.txt` and in the job summary, and is not a clean run.
- A test that fails then passes without a code change is quarantined within 1 working day: moved to a
  `quarantine` tag with an issue linked in the test name, excluded from the required set, and listed in
  the monthly review. Quarantine over 14 days blocks the next release unless the owner accepts the risk.
- Acceptance tests are never silently quarantined; qa-lead and the team lead decide.
- Every run uploads traces, screenshots and Maestro output, with synthetic data only.
- **Current quarantine (19 Dec 2026, qa-lead and team lead,
  [issue #3](https://github.com/rahuldawda/family-health-records/issues/3)):** `e2e/mobile/STORY-093-pseudo-locale.yaml`
  on Android. The old CI harness switched the emulator's system locale with a mid-run zygote restart, and that restart
  failed in 3 of about 7 runs; the flow itself is not at fault. The harness now runs the flow on a second emulator boot
  where it sets `persist.sys.locale` to en-XA as root and does a full `adb reboot`, then waits for `sys.boot_completed`
  (no zygote restart); that method is under test in CI. `-prop persist.sys.locale=en-XA` was tried and is verified rejected:
  "WARNING | unexpected '-prop' value ('persist.sys.locale=en-XA'), only 'qemu.*' properties are supported" (CI run 50527547723). The flow file is unchanged and keeps its protection.
  `scripts/ci/run-maestro.sh` runs it once on every PR, never retried, without blocking the `android` check, and
  reports `QUARANTINED (issue #3): PASS`, `FAIL (HARNESS)` or `FAIL (FLOW)` in the job summary. A FLOW failure is a
  visible warning and gets its own issue. **Coverage while quarantined:** Android has no blocking en-XA test.
  `e2e/web/STORY-093-home-smoke.spec.ts` blocks in three browsers, and the i18n unit and lint checks block.
  STORY-095-api36-smoke and the APK checks stay blocking. **Expiry:** when the issue #3 fix (a second emulator boot
  with the locale set at boot, no mid-run restart) has 10 consecutive clean full CI runs, approved by the qa-lead
  from the run links; no later than the start of slice 2, when it returns to the qa-lead for a decision.
  Releases are not covered by the quarantine (RELEASE_GATES G1).

## 15. Protecting acceptance tests
1. qa-lead writes failing acceptance tests per story from its criteria, before any code.
2. The team lead reviews them and adds their paths to `.claude/protected-tests.txt` in a separate
   commit (only the team lead edits `.claude/`; the hooks block subagents).
3. Developers may not edit, weaken or delete protected tests. A needed change goes via qa-lead (who
   writes the amended test and the reason) and the team lead.
4. CI check `protected-tests`: fails the PR if a protected file changed without the label
   `qa-approved`, which only qa-lead or the team lead adds. (devops-release implements; name of the
   mechanism is theirs. Reason: hooks guard local agent sessions, CI guards everyone.)
5. Weakening includes: lowering a threshold in `golden-floor.json`, adding `skip`/`only`/`todo`,
   widening a timeout, loosening an assertion, or adding an axe allow-list entry. CI greps for these in
   protected paths.

## 16. The "prove it fails once" rule
Before a new test is accepted, the author shows it failing against the broken behaviour once, and
pastes the failing output in the PR next to the passing output. Ways: test written first against
missing code (normal path); or revert the fix / temporarily break the feature locally. For pgTAP, drop the
policy or flip a role and show the cell fail. For Maestro/Playwright, show the failing run (trace/screenshot
path). Reason: a test never seen failing may not test anything. qa-lead rejects PRs without it.

## 17. Coverage of MVP requirement categories (each category names its levels)

| REQ | Category | Primary levels |
| --- | --- | --- |
| 001-003 | Upload, scan, share, bulk import | Unit (file handling), integration, Maestro (share intent, process death, resume), Playwright (web upload), contract (signed upload URL) |
| 004 | PDF optimisation | PDF page-removal tests (section 9), unit (size accounting), Maestro (device run) |
| 005-007 | Types, duplicates, header fields | Unit + golden (document-level fields), integration (duplicate rule) |
| 008-010 | Extraction, dictionary, Gemini Nano | Golden tests, unit (dictionary), fake-provider tests, manual real-device check |
| 011 | Handwriting not read | Unit/golden: handwritten fixture yields no medicine names; UI label check |
| 012-014 | Search, filters, timeline | Integration (typo tolerance on seeded data), Playwright + Maestro (chips, combine) |
| 015-016 | Trends, health summary | Unit (series, same-day tests), Playwright/Maestro visual + a11y; axe |
| 017-019 | Doctor Mode, visit summary, emergency card | Maestro + Playwright, print/A4 test, offline test, a11y |
| 020-021 | Medicines, insurance | Unit (dose parsing 1-0-1), integration, UI |
| 022-026 | Accounts, roles, managed profiles, invites, activity log | pgTAP (matrix), contract tests, UI |
| 027-028 | Calm Mode, accessibility | Maestro, Playwright, section 6 |
| 029-030 | App lock, offline | Maestro (background 5 minutes, flight mode, cache wipe), unit |
| 031-032 | Trash, source deleted | pgTAP, integration, UI |
| 033-035 | Google sign-in, invite-only, delete and export | End-to-end sign-in test, pgTAP, contract, Playwright (deletion page); owner-only "export everything I can see" tested by role: owner succeeds, others denied (OD-003) |
| 036 | Signed APK and update check | Release-job checks, Maestro update-check flow against a mock release endpoint, RELEASE_GATES |
| Cross-cutting | i18n, mg/dL default, disclaimer, consent, API 36, no health data in logs, keep-alive, backups, storage routing, `encryption_version` | Unit (no hard-coded strings lint), UI, log-leak test, pgTAP, contract, backup tests, scheduled jobs |

The requirements-analyst's `docs/stories/TRACEABILITY.md` is the master map; qa-lead checks that every
story has at least one named test at the level above before a story starts.

## 18. Open points for the team lead
1. Accuracy floor numbers (section 8): process decided (OD-006); numbers proposed after the first golden run.
2. Maestro on API 36 and KVM on the runner: slice 1 spike (sections 5.1, 12).
3. TalkBack and Accessibility Scanner are manual: accepted as release-time manual gates?
4. Owner-provided Gemini Nano phone and test Google account: decided (OD-018); needed by slice 5 and for the first release.
5. Sign-in E2E: stand-in provider in CI plus owner manual check each release (OD-019, decided); see section 5.3.
6. App name and package id (OD-022) are still OPEN; tests must not hard-code them (read from config).
