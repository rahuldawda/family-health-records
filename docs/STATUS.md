# Status (23 Dec 2026, about 04:00 UTC: hand-over to new models)

Work is paused for a change of models. No agent is running; the hourly watchdog and the 12-hourly status task are switched
off. Nothing is on auto-merge. Every piece of work from the old session is pushed (see "Branches without a PR").
Older history (slices 0 to 3, deploys 1 to 3, the slice 1 and 2 follow-up lists): [archive/STATUS-2026-12-20.md](archive/STATUS-2026-12-20.md).

## Where v1 stands
- **Goal (owner, 22 Dec 2026, OD-026):** years of lab results as time series. v1 reads digital PDFs only; values the app
  is confident about are auto-accepted above the floors (OD-027), and doubtful ones go to "Values to check". Scope and
  order: [stories/SLICE5_6_PLAN.md](stories/SLICE5_6_PLAN.md), "v1 scope". After v1: S6-A1 (scans and photos, OCR).
- **On `main`:** slices 1 to 4, and from slice 5: S5-0a, S5-0b, S5-A1 to A7, S5-A10, S5-B1 to B6 (PRs #13 to #133).
  The layout C design and the Cool/Warm colour choice are specified (#128, OD-034, OD-035) but not built.
- **In open PRs (v1):** S5-A8, A9, A11, B7, B8, B9, the auto-accept floors, and the consent-text publishing script.
- **Not built, needed before the privacy text is published:** the in-app privacy contact line (from the build values
  `VITE_PRIVACY_CONTACT_*` and `EXPO_PUBLIC_PRIVACY_CONTACT_*`, never in git) and asking people to agree again after a
  policy change (OD-032).

## Deploys: read before merging anything
- A merge to `main` that touches `backend/supabase/**` or `.github/workflows/deploy-backend.yml` **deploys to the hosted
  Supabase project** (`deploy-backend.yml`, environment `production`). The latest deploys ran on 21 and 22 Dec 2026 and
  succeeded (for example run 51073837668, PR #123). Whether the `production` environment now needs an approval could not
  be checked from the cloud session (that API path is blocked); assume a merge deploys at once.
- Every open feature PR below except #100 and #113 adds a migration, so **each of those merges deploys**. On 23 Dec
  the owner said not to merge anything that deploys until the new team takes over.
- The web app and the APK deploy only by hand (`deploy-web.yml` and `release.yml` are `workflow_dispatch`; production
  web needs the owner's approval). Docs-only merges deploy nothing.

## Open PRs, in merge order
Merge rule: one migration PR at a time, in timestamp order, each with `main` merged in and every required check green.
Migrations: A9 `20261222060000`, B7 `070000`, floors `080000`, consent texts `090000`. B8 and A11 carry copies of B7's
and the floors' migrations (they are stacked); those copies must be identical when their base merges.

| # | PR | Branch @ head | Waits for | Next action |
| --- | --- | --- | --- | --- |
| 1 | [#121](https://github.com/rahuldawda/family-health-records/pull/121) S5-A9 duplicates (also carries S5-A8) | `feat/s5-a9-duplicates` @ 85e0cd4 | the S5-A8 flow fix below (Android fails on it here too, job 158246578574); PR body with evidence | Merge in the A8 fix once it is on `feat/s5-a8-suggestions`; when green, finish the body (it already has the local evidence on 0faed6d: lint, typecheck, i18n keys, `pnpm test:changed` 4084 passed; re-run on the final head), mark ready, merge. Security approved @109fc8a, design approved @d84d86b. Merging it also lands #100. |
| 1a | [#100](https://github.com/rahuldawda/family-health-records/pull/100) S5-A8 suggestions | `feat/s5-a8-suggestions` @ dbed314 | `STORY-011-metadata-confirm` after-check | The saved row has 14 extra characters: lab field 24 long (edited string once, wanted 15), doctor 19 (wanted 14); no newline. Most likely `tapOn` puts the cursor inside the suggested text and `eraseText` deletes only backwards, so the suggested text's tail stays. Fix the flow (clear the field fully) with a fast-path amendment, then apply `amend-a8-suggestions-driver-ran` after the first green run. Security approved; design's last recorded verdict was changes requested @e9ad845 (re-check before merge). The PR title still says "docs(design): UI contract"; retitle it. |
| 2 | [#105](https://github.com/rahuldawda/family-health-records/pull/105) S5-B7 trends | `feat/s5-b7-trends` @ fa0db84 | its turn (after #121) | **All required checks green on fa0db84** (23 Dec, 03:40 UTC). Security and design approved. Merge `main` in, write the PR body with evidence, mark ready. If #121 stays blocked, renumber A9's migration after `070000` so B7 can go first (the Supabase CLI refuses a migration older than the last one applied: docs/CI.md, "Database reset"). Follow-up: reset the Trends scroll position when the level changes (presets to all tests). Retitle the PR (it still says "docs(design)"). |
| 3 | [#120](https://github.com/rahuldawda/family-health-records/pull/120) auto-accept floors | `feat/auto-accept-floors` @ e2d1300 | its turn (after #105); `main` merged in | All checks green on e2d1300 but behind `main`. Security approved (Low: no server-side `embedded_ocr` text source). |
| 4 | [#119](https://github.com/rahuldawda/family-health-records/pull/119) consent-text publishing script | `fix/publish-consent-texts` @ 2623da2 | CI; its turn (after #120) | OD-030 is recorded on this branch as decided. The privacy text `privacy-841f8df9` has no `[OPEN]` left; "outside India, in Europe" is UNVERIFIED (provider sites unreachable). Publishing the texts on hosted stays blocked by the two missing features above. |
| 5 | [#114](https://github.com/rahuldawda/family-health-records/pull/114) S5-B8 health summary | `feat/s5-b8-summary` @ 10696f7 (stacked on B7) | Android CI; #105 | Three STORY-028 fixes pushed (scroll time, label check, Calm read on Home), unverified on a device. Design and security approved. Merge `main` after #105 lands. |
| 6 | [#125](https://github.com/rahuldawda/family-health-records/pull/125) S5-A11 values to check | `feat/s5-a11-values-to-check` @ 49b06c7 (contains the floors) | CI; #120 | Two app fixes (review-gone race; WebKit lazy crop image) pushed, WebKit unverified. Earlier Firefox items (hold on page close, review-gone) unverified. The builder said the Bigger/Smaller test needs a QA amendment; no unapplied A11 script was found on the branch, so check the latest CI first. Security approved (on condition #120 merges first), design approved. |
| 7 | [#113](https://github.com/rahuldawda/family-health-records/pull/113) S5-B9 reports | `feat/s5-b9-reports` @ e26c708 | `STORY-025-timeline` on Android | After Back from a report the list keeps its scroll offset, so `reports-title` is above the window (job 158240403647). Needs a fast-path amendment: scroll UP to `reports-title` after `back`. Design approved @49d1f4e; web-qa's last verdict: minor changes requested. No migration. |

## Branches without a PR
| Branch | What it is | Next action |
| --- | --- | --- |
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
- **On a PR branch:** `amend-a8-suggestions-driver-ran` (A8 and A9): apply after the first green A8 Android run.
- **Needed, not written yet:** #100 field clearing, #113 scroll up after Back (both above).

## Open owner decisions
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
