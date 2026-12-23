# Status (23 Dec 2026, about 08:00 UTC)

The new team took over on 23 Dec 2026. The owner's go-ahead that day: start the work, merge each open PR once it is green
(merges that touch the database deploy), report progress every day, ask when a requirement is unclear, assume nothing.
Older history (slices 0 to 3, deploys 1 to 3, the slice 1 and 2 follow-up lists): [archive/STATUS-2026-12-20.md](archive/STATUS-2026-12-20.md).

## Where v1 stands
- **Goal (owner, 22 Dec 2026, OD-026):** years of lab results as time series. v1 reads digital PDFs only; values the app
  is confident about are auto-accepted above the floors (OD-027), and doubtful ones go to "Values to check". Scope and
  order: [stories/SLICE5_6_PLAN.md](stories/SLICE5_6_PLAN.md), "v1 scope". After v1: S6-A1 (scans and photos, OCR).
- **Progress, counted per story and platform:** [stories/V1_PROGRESS.md](stories/V1_PROGRESS.md) (rule, table and the
  command that recounts it). Counted at cc86b356: web 26 of 53, Android 21 of 59, backend 39 of 47. The merges since then
  (listed below) are fixes and CI; no cell is recounted yet.
- **The largest gap:** no app calls the parser, and no client writes `lab_values`, so an uploaded report shows no values in
  Trends. Being built as S5-A12 (STORY-108, branch `feat/s5-a12-save-values`).
- **Auto-accept is off** and stays off until the owner decides and the S5-A12 security findings are fixed
  (docs/architecture/auto-accept-floors.md, section 6).
- **On `main`:** slices 1 to 4, and from slice 5: S5-0a, S5-0b, S5-A1 to A7, S5-A10, S5-B1 to B7.
  The layout C design and the Cool/Warm colour choice are specified (#128, OD-034, OD-035) but not built.
- **Not built, needed before the privacy text is published:** the in-app privacy contact line (STORY-109) and asking people
  to agree again after a policy change (OD-032, STORY-110).

## Deploys: read before merging anything
- A merge to `main` that touches `backend/supabase/**` or `.github/workflows/deploy-backend.yml` **deploys to the hosted
  Supabase project at once** (`deploy-backend.yml`; no approval step was seen). Latest checked: run 51272492169 on f97d166f (#141),
  success, 23 Dec 2026; the run for e7838b76 (#143) was queued at 08:00 UTC.
- The web app and the APK deploy only by hand (`deploy-web.yml` and `release.yml` are `workflow_dispatch`; production
  web needs the owner's approval). Docs-only merges deploy nothing.

## Merged on 23 Dec 2026
#105, #137, #139, #136 (Android start on a network that does not answer), #141, #144 (ratios and pH are drawn, and always wait
for a person), #143 (a sign-in outage answers 503 and no longer looks like a signed-out person).

## Open PRs, in merge order
Merge rule: one migration PR at a time, in timestamp order, every required check green on the head that merges, and the
reviews of docs/team/TEAM_LEAD.md recorded against that head. A claim in this file is not a review: #105 was merged on 23 Dec
on a design approval noted here that had no commit behind it, and the design check then asked for changes ([#147](https://github.com/rahuldawda/family-health-records/pull/147)).
Migrations: A9 `20261222075000`, floors `080000`, consent texts `090000`.

| # | PR | Waits for |
| --- | --- | --- |
| any | [#142](https://github.com/rahuldawda/family-health-records/pull/142) text gates for the web deploy | Android job, run again after Maestro's server died in the engine self-test |
| any | [#138](https://github.com/rahuldawda/family-health-records/pull/138) nightly CI | the fix for the emulator going offline (below) |
| any | [#145](https://github.com/rahuldawda/family-health-records/pull/145) android-flows workflow | CI |
| any | [#146](https://github.com/rahuldawda/family-health-records/pull/146) people list after an offline start | CI; then [#140](https://github.com/rahuldawda/family-health-records/pull/140) (main merged in) |
| any | [#114](https://github.com/rahuldawda/family-health-records/pull/114) S5-B8 health summary | the Android flows in parallel parts (`ci/android-parallel`): its Android job ran into the 40-minute limit with no failing flow |
| any | [#113](https://github.com/rahuldawda/family-health-records/pull/113) S5-B9 reports | CI. Follow-ups before a release: `feat/s5-b9-followups` (unfinished uploads must not show) |
| any | [#147](https://github.com/rahuldawda/family-health-records/pull/147) Trends design follow-up | design on 99ed528e; CI |
| 1 | [#121](https://github.com/rahuldawda/family-health-records/pull/121) S5-A9 duplicates (carries S5-A8, [#100](https://github.com/rahuldawda/family-health-records/pull/100)) | CI |
| 2 | [#120](https://github.com/rahuldawda/family-health-records/pull/120) auto-accept checks, switch off | #121; CI |
| 3 | [#125](https://github.com/rahuldawda/family-health-records/pull/125) S5-A11 values to check | #120 (it keeps the switch off, so never before it); CI |
| 4 | [#119](https://github.com/rahuldawda/family-health-records/pull/119) consent texts | #121 and #120, then main merged in; CI |
| later | S5-A12 save the values read (STORY-108) | the security findings H-A to M-D; #121, #120, #125 |

## Work on branches, no PR yet
| Branch | What it is | State |
| --- | --- | --- |
| `fix/story-087-android-export` | "Download my data" on Android opened the picked file read-only and could never save | cause fixed and approved by security; the left-behind file and Stop are being fixed. Blocks a release |
| `fix/android-request-limits`, `fix/token-refresh-limit`, `fix/write-outcome-truth` | time limits, and the truth after a lost answer | security approved; the words of `docs/design/contracts/LOST-ANSWERS.md` are being built |
| `fix/story-058-stored-pick`, `fix/story-058-everyone-unconfirmed`, `fix/story-058-person-sheet-height` | the right person after an offline start; the "Whose reports?" sheet on small screens | security approved the first two; design approved the third |
| `fix/story-067-lost-join-answer`, `fix/story-067-paste-message` | joining when the answer is lost; pasting a whole message | security approved; after #140 |
| `feat/story-109-privacy-contact` | the privacy contact in the app | security approved; two small design changes; needs the owner's address for a release |
| `feat/story-110-agree-again-db` | agree again after a policy change, database part | qa-lead approved the amendment; merges only with its screens |
| `fix/disabled-look-and-headline`, `fix/web-open-file` | design rulings of 23 Dec | in review, in work |
| `ci/consent-signoff-gates` | a release needs a sign-off for each of the five consent texts | security approved; after #119 and #142 |
| `ci/android-parallel` | Android CI in five parallel parts | being updated from #121 and `main`; urgent, because #114, #113, #121 and #125 all add flows to a job that is at its limit |
| `test/android-unrun-flows`, `test/story-087-088-android-flows` | flows CI never ran | after `ci/android-parallel` and #145 |
| `fix/story-051-offline-expired-session` | opening the saved emergency card when the session has expired offline | waits for an owner decision |

## Nightly run, backups and usage
- The nightly `ci` run failed or was cut off on 20, 21 and 22 Dec: the flake ledger hit its time limit and Android flows
  failed. Fix for the ledger and for a leaked 120 s flow limit: branch `ci/nightly-flake-ledger`. The STORY-078 5-minute
  flow cannot pass with the 5 s lock of the E2E build; the qa-lead has it.
- **Emulator goes offline:** about one in six engine self-tests failed within seconds. In one log Maestro's error is adb's "device
  offline", shortly after the emulator loads its snapshot. Being reproduced and fixed (`ci/engines-selftest-diagnostics`).
- `backup.yml` and `usage.yml` have always been skipped, because their repository settings are missing. **There is no
  backup of the hosted database from this project yet**, and a restore has never been tested.
- Release settings (Google client id, privacy contact, text gates): branch `ci/release-build-settings`.

## Old branches
| Branch | What it is | Next action |
| --- | --- | --- |
| `feat/s5-a1-dictionary`, `fix/http-cache-test-order`, `test/s4-8-purge-claim`, `test/s4-10-e2e`, `test/s5-0b-e2e`, `test/s5-0b-shell`, `test/s5-a3-e2e`, `test/s5-a4-removal`, `test/s5-b1-disclaimer`, `test/s5-b2-emergency` | Fully merged leftovers (checked 23 Dec) | Delete. |
| `wip/2026-12-23/*` (13 branches) | Work saved from the old session's worktrees on 23 Dec: uncommitted changes (one commit on top of the worktree's head) or commits that were never pushed. Not reviewed. | Read before reusing; most are superseded. Listed below. Delete when no longer needed (this session's GitHub access cannot delete branches). |
| `feat/s5-b10-report-page` | S5-B10 (v1.1) plan-stage docs and QA prep | Leave until v1.1. |
| `feat/slice-1-skeleton-jgttrt` | The old session's default branch: one hook commit, already on `main` through #108 | Delete. |
| `test/001-csp-source` | Amendment script `amend-001-csp-source` (the same script is on `main`, not applied) | See "Unapplied amendments". Delete the branch. |
| `test/s4-10-delete-account`, `test/s5-a5-android-engines`, `test/s5-artefact-markers` | Old amendment-script branches; their scripts are applied on `main` | Delete. |
| `test/android-font-scale-proof` | "DO NOT MERGE" proof that the font-scale check fails when a button is pushed off-screen | Delete. |
| `ci/e2e-storage-proof` | Old MinIO origin experiment (20 Dec), superseded | Delete. |
| `dependabot/npm_and_yarn/npm-major-*`, `npm-minor-and-patch-*` | Dependabot updates (19 Dec) | Close; Expo pins the versions (ADR-001). |

The 13 `wip/2026-12-23/*` branches: `a8dump` (a test probe edit), `agent-a9ee9626-en-xa-locale` (19 Dec locale fix, superseded),
`agent-afa0f2be-affected-only` (20 Dec CI work, merged another way), `fhr-floors` and `fhr-floors-v2` (floors test edits),
`fhr-s2-react` (size token refactor, OD-023 D4), `fhr-s3-sec` (slice 4 security review copies), `fhr-s5-a1-dict`
(dictionary notes edit), `fhr-s5-b7-qa` (B7 QA commits, landed on the B7 branch as other commits), `fhr-spike-q2` (stand-in
OIDC shim spike), `fhr-t-s4-9v` (a CSP storage test edit), `fhr-val-a5` and `fhr-val-csp` (validation checkouts).

## Unapplied test amendments
Protected tests change only through scripts in `docs/testing/s*-protected-amendments/` (see docs/team/TEAM_LEAD.md).
A script is applied when its record `.claude/protected-tests.d/<script>.txt` exists; older scripts have no record, so
the list below comes from running each script with `--check` (its old text is still in the file).
- **On `main`, old text still present** (never applied, or superseded by a later edit: read each before applying):
  `s3-protected-amendments/amend-handover-email`, `amend-ui-contract-nav`, `amend-web-run-2`;
  `s4-protected-amendments/amend-age-gate-live-consent`;
  `s5-protected-amendments/amend-001-csp-source`, `amend-067-065-wait-for-signin-before-link`, `amend-a3-dist-scan-parser`,
  `amend-b3-db-selfcheck-host`.
- `amend-001-csp-source` and `amend-a3-dist-scan-parser` no longer apply with `--check` (23 Dec).
- **On a PR branch:** `amend-a8-suggestions-driver-ran` (A8 and A9): apply after the first green A8 Android run.
- **Applied on 23 Dec, not yet proven on Android:** `amend-a8-clear-fields-fully` (#100), `amend-b9-scroll-after-back` (#113).

## Open owner decisions
Asked on 23 Dec 2026, no answer yet (the full questions, with options, are in the chat with the owner):
app name and package id; fixing mistakes in v1 (open, correct or delete a report; edit a person); layout C before or after v1;
auto-accept on from day one or off until checked on real reports; cancelling an invite; a doctor to check the 15 key tests, the
WBC unit rule and the possible ranges; the family's oldest phones; whether the date shown at the deletion request is enough;
the privacy contact address; warning when the same report comes as a different file (STORY-010: in v1, but no app calls it);
how long saved emergency cards stay readable offline; a QR scanner inside the app.
- **OD-022:** app name and Android package id. Needed before the first signed APK (slice 10). Suggestion given:
  `io.github.rahuldawda.familyhealth`; no answer yet.
- **Counsel (from OD-030 and OD-031, not owner decisions):** the DPDP reading on transfers abroad (s.16, Rule 15) and the
  12-month deletion-record retention are UNVERIFIED at the official sources.
- **CI split (proposed 23 Dec 2026, no answer yet):** (a) web-first and Android PRs per feature; (b) the Android job only
  when mobile or e2e-mobile files change, with core and backend covered on Android nightly; (c) Chromium-only web e2e on
  PRs, with Firefox and WebKit nightly and before a release. Not started.
- **The pre-guard's `>` rule:** narrowing it (so reviewers can redirect output while running protected specs) was refused
  by the session's auto mode and is the owner's call. Until then, run protected specs by test name.
- Not yet raised as a decision: on Android, Back on the review screen cancels the upload (A7 design) and discards edits
  without asking; design was asked whether to add a "Discard this report?" question.

## Known traps
- **Stale checkouts revert other people's work.** It happened 4 times (ab16dd1, 83a67e2, 92a1ffb, 79a192b;
  79a192b reverted 153 files). CI now fails a PR that reverts `main` (`scripts/ci/check-stale-revert.mjs`, in the
  `security` job, #133). Before every push: `git fetch origin <branch>` and `git diff --stat origin/<branch>..HEAD`
  (CLAUDE.md, "Working on shared branches"). Many old worktrees on disk are such stale copies; never commit from one.
- **Android CI is the long pole:** about 27 to 45 minutes; `adb: device offline` is routine and retried; a step over 40
  minutes is cut off. Since #133 a PR's failing job no longer cancels the others (label `fail-fast` opts back in), and
  `android-flows.yml` can run chosen flows only.
- **Maestro:** elements below the fold need `scrollUntilVisible` (it wants 100% visibility, and lists keep their scroll
  offset after Back or a level change, so scroll UP too); `hideKeyboard` sends Back, which cancels an upload (use
  `pressKey: Enter`); scroll lists in a sheet with `swipe from: id`; a tap under the status bar does nothing; `maestro
  hierarchy` lists views that TalkBack hides.
- **WebKit:** `loading="lazy"` images can stay hidden at 0 size; WebKit catches real bugs that Chromium does not.
- **Local database after a migration edit:** an existing local stack does not re-apply an edited migration; use
  `pnpm test:local <suite> --fresh-stack` before reporting a database failure.
- **The pre-guard hook** blocks any command that names a protected test together with a write-like token (`>`, `-i`,
  heredocs, eslint `--fix`). Run protected specs by test name (`--grep "STORY-058"`), not by path.
- **Cloud container:** it restarts often and Docker is stopped; start it with `nohup dockerd &`. The disk persists.
  Official sites of Supabase, Cloudflare, Backblaze and the Indian government were unreachable from it, so facts from
  those sources in these docs were last checked on 19 Dec 2026 or are marked UNVERIFIED.

More open follow-ups from the reviews: [team/OPEN_FOLLOWUPS.md](team/OPEN_FOLLOWUPS.md).
