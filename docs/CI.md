# CI

Owner: devops-release. Status: slice 1, measured on PR #2 (19 Dec 2026). Times below are measured unless
marked ESTIMATE; each job's summary has a Timings table for its own run.
Design: docs/adr/ADR-008-ci-layout.md. Test levels: docs/testing/TEST_STRATEGY.md sections 11, 12, 14.
Which slice 1 test runs where: docs/testing/SLICE1_ACCEPTANCE.md section 9.

## For the owner: CI needs no secret
No job in `.github/workflows/ci.yml` reads a GitHub secret or variable. The Edge Function job makes its
own random throwaway secrets on each run and masks them. Nothing to add under Settings, Secrets for CI.
(The scheduled ops workflows and releases have their own secrets and environments; see ADR-005, ADR-008.)

Two things only the owner can do, once the workflow has run on a PR (so the check names exist):
1. Settings, Rules, Rulesets: require these status checks on `main`, spelled exactly:
   `lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`.
2. Settings, Code security: leave CodeQL "default setup" OFF. The `security` job runs CodeQL itself, and
   GitHub rejects results from an advanced workflow while default setup is on.

## Files
| File | Purpose |
| --- | --- |
| `.github/workflows/ci.yml` | The `changes` job, the eight required jobs and `report-failure`. Triggers: `pull_request`, `push` to `main`, and a nightly `schedule`. |
| `.github/actions/setup/action.yml` | Local composite action: pnpm, Node (from `.nvmrc`), pnpm store cache, Turborepo cache, `pnpm install --frozen-lockfile`. |
| `.github/actions/minio-image/action.yml` | Local composite action: restores or builds the cache of the pinned MinIO image ("S3 stand-in: MinIO"). |
| `.github/dependabot.yml` | Weekly grouped updates: npm (root workspace and `fixtures/generator`) and GitHub Actions. |
| `scripts/ci/` | `changes.mjs` and `changes.test.mjs` (which jobs run on a PR), `timing.sh` (job summary timings), `run-maestro.sh` (flows on the emulator), `verify-pdfium.mjs`, `check-pdfium-lock.mjs`, `check-apk-pdfium.mjs`, `check-engines-report.mjs`, `engine-decisions.mjs`, `fetch-pdfium.mjs`, `lock-for-abis.mjs`, `write-engine-fixtures.mjs` and `run-engines-selftest.sh` (the PDFium pin and the Android engine gates of S5-A5, `apps/mobile/README.md`), `secret-scan.mjs`, `check-licenses.mjs`, `check-repo-hygiene.mjs` (with `check-migrations.mjs`), `telemetry-trap.sh` (CLI telemetry proof). |

| `scripts/ci/` | `changes.mjs` and `changes.test.mjs` (which jobs run on a PR), `timing.sh` (job summary timings), `run-maestro.sh` (flows on the emulator), `secret-scan.mjs`, `check-licenses.mjs`, `check-repo-hygiene.mjs`, `telemetry-trap.sh` (CLI telemetry proof), `minio.sh`, `minio-image.txt` and `s3-sigv4.mjs` (the S3 stand-in). |

## Rules every job follows
- **In a script with `pipefail`, don't pipe a program that writes several lines into `grep -q`.** grep leaves at the first match, the program is stopped by SIGPIPE (141), and the script reads "not found". Read the output
  into a variable first, then `grep -q ... <<< "${out}"`. (Nightly 51862676138; `check-saved-export.sh`.)
- `permissions: {}` at the top of the workflow. Each job grants `contents: read` only; `security` also gets
  `security-events: write` (CodeQL upload). Checkout uses `persist-credentials: false`.
- Every third-party action is pinned to a full commit SHA with its version in a comment (table below).
  Dependabot proposes updates and keeps the pin style.
- Each of the eight required checks reports on every run of `ci.yml`. There are no path filters and no job-level skip of
  a required job: one that is not needed writes "not affected" to its summary (see "Affected-only jobs"). The jobs behind
  `web-e2e` and `android` are skipped as jobs then, and take no runner.
- `concurrency` cancels a superseded run of the same PR (`cancel-in-progress` is true only for `pull_request`). A run on
  `main` that has started is never cancelled (see "One main run at a time").
- Install is `pnpm install --frozen-lockfile`. The pnpm version comes from `packageManager` (12.30.1), Node from
  `.nvmrc` (26).
- No retries on PR runs (TEST_STRATEGY section 14).
- `timeout-minutes` stops a hung job; it is not the budget. The budget is 20 minutes of wall clock per PR,
  which is the longest job, because the jobs run in parallel.

## Affected-only jobs (pull requests and `main`)
Added 20 Dec 2026. Goal: a PR that touches only the web app should not boot an emulator. The rules below are for the
qa-lead to approve; they are implemented in `scripts/ci/changes.mjs` and self-tested by `scripts/ci/changes.test.mjs`.

### What happens
1. The `changes` job (not a required check, about 0.5 min) checks out depth 2. On a `pull_request` event `HEAD` is the
   merge of the PR into the current base, so `HEAD^1..HEAD` is exactly the PR's change. It installs only the root
   project (`pnpm install --frozen-lockfile --filter family-health-records`, which holds `turbo`), runs the script's
   self-test, then `node scripts/ci/changes.mjs --base HEAD^1 --head HEAD`.
2. The script lists the changed files with `git diff`, asks Turborepo for the affected packages
   (`TURBO_SCM_BASE=HEAD^1 TURBO_SCM_HEAD=HEAD pnpm exec turbo ls --affected --output json`; "affected" includes the
   dependents of a changed package, so an `@fhr/i18n` change marks `@fhr/web` and `@fhr/mobile`), and writes one
   output per job plus a table in the `changes` job summary.
3. Each of the eight jobs has `needs: changes` and `if: ${{ !cancelled() }}` at job level only (so it always starts),
   and every step has `if: needs.changes.outputs.<job> != 'false'`. When the job is not needed, its first step writes
   "not affected" plus the reason to the job summary, every other step is skipped, and the job finishes green in a few
   seconds. The required check therefore always reports a real result. If `changes` itself fails, its outputs are
   empty, which counts as "run".

### The rules (qa-lead to approve)
The nightly run and a manual run: all eight jobs, always, with no filtering.

**Push to `main` (devops-release, 23 Dec 2026).** The same table, applied to everything since the **last green run on `main`**
(`node scripts/ci/changes.mjs --since-last-green`, `scripts/ci/last-green.mjs`). Green means: a `ci.yml` run on `main` (push,
nightly or manual) that succeeded, with all eight required jobs successful, on an ancestor of the pushed commit. So a commit
whose run failed, or that never had a run, is judged again with every later push until a run is green. If there is no such run
among the last 30 successful ones, or the lookup fails, or a workflow, lockfile or CI script changed (rules 1, 2 and 4), all
eight run. The lookup reads the Actions API with the job's token: `actions: read` on the `changes` job, nothing else. The push
run checks out the full history for the diff. Self-test: `scripts/ci/last-green.test.mjs`.

On a pull request or a push to `main`, classify every changed file. The first matching rule wins, and one file that matches rule 1 to 5 or 11
is enough to run everything:

| # | Changed file | Effect |
| --- | --- | --- |
| 1 | `pnpm-lock.yaml`, `pnpm-workspace.yaml`, root `package.json`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.nvmrc`, `.npmrc`, `.gitignore`, `.gitattributes` | **All 8 jobs** |
| 2 | anything under `.github/` (workflows, the setup action, Dependabot, CodeQL config) | **All 8 jobs** |
| 3 | the protected-test lists (`.claude/protected-tests.txt` and `.claude/protected-tests.d/*.txt`), or any file named in them | **All 8 jobs** |
| 4 | anything under `scripts/ci/` | **All 8 jobs** |
| 5 | test harnesses: `vitest*.config.*` anywhere, `playwright*.config.*` anywhere, `test/helpers/**` anywhere, `e2e/package.json` | **All 8 jobs** |
| 5b | `DOC_INPUTS`: `docs/compliance/**` and `docs/INSTALL_GUIDE.md` (tests read them; see "Documents that tests read") | `unit` (the consent texts also `web-e2e`) |
| 6 | documentation and agent configuration: `docs/**`, any `*.md`, `.claude/**` (except rule 3), `LICENSE*` | counts as docs (see below) |
| 7 | `fixtures/**` | `unit`, `golden` |
| 8 | `e2e/web/**` | `web-e2e` |
| 9 | `e2e/mobile/**` (Maestro flows) | `android` |
| 9b | `e2e/support/**` (stand-in OIDC provider, seed, flow helpers: used by Playwright, Maestro and the backend contract tests) | `functions`, `web-e2e`, `android` |
| 9c | `packages/core/src/consent-versions.ts` (imported by the shared seed of the function tests) | `functions`, plus rule 10 |
| 10 | a file inside a workspace package | the packages Turborepo reports as affected, mapped as in the next table |
| 11 | any other file (outside every package, not listed above) | **All 8 jobs** (fail safe) |

- **Docs-only PR** (every changed file is rule 6): only `lint-types` and `security` run. The other six report "not affected".
- **Any other PR**: `lint-types` and `security` always run in full (cheap and cross-cutting: lint, types, i18n keys,
  hygiene, secret scan, audit, licences, CodeQL), plus the jobs this table gives:

| Affected package (Turborepo, dependents included) | Jobs it triggers |
| --- | --- |
| `@fhr/core` | `unit`, `golden` |
| `@fhr/i18n` | `unit` (and, through the graph, every app that uses it) |
| `@fhr/ui` | `unit` (and its dependent apps) |
| `@fhr/web` | `unit`, `web-e2e` |
| `@fhr/mobile` | `unit`, `android` |
| `@fhr/ops` | `unit`, `db` (it runs the backup and restore pipeline), `functions` (ops integration tests) |
| `@fhr/backend` (`backend/supabase`) | `unit` (core and ops tests read backend files), `db`, `functions`, and `web-e2e` and `android` (both start the local backend: migrations, Auth config, Edge Functions) |
| `@fhr/e2e` | nothing by itself: rules 8 and 9 and the next row pick the job by folder |
| a package not in this table | **All 8 jobs** (fail safe, and the self-test checks it) |

A job that runs, runs in full (`pnpm test`, not a subset). Affected-only decides whether a job runs, not what is inside it.
Examples, from the script's self-test: a web-only change runs `lint-types`, `unit`, `web-e2e`, `security`; a `packages/core`
change runs `lint-types`, `unit`, `golden`, `security` and, because both apps depend on `@fhr/core`, `web-e2e` and `android`; an `@fhr/i18n`
change runs `unit`, `web-e2e`, `android`; a migration runs `lint-types`, `db`, `functions`, `web-e2e`, `android`, `security`. **When a new workspace package or a new job is added, update `PACKAGE_JOBS` in
`scripts/ci/changes.mjs` and this table**, or the package runs everything.

### Why the required checks still report
The workflow has no `paths:` filter, and none of the eight required checks is skipped as a job. `lint-types`, `unit`, `db`,
`functions`, `golden` and `security` skip their steps and finish green. `web-e2e` and `android` are aggregate jobs with
`if: always()`: when `changes` succeeded and says "not affected", the jobs behind them (`web-e2e-shard`, `android-build`,
`android-part`) are skipped as jobs and the aggregate reports `success`; in every other case it passes only if those jobs
succeeded (truth table in `scripts/ci/ci-runners.test.mjs` and `android-parts.test.mjs`). The skipped jobs are not required
checks, so no merge rests on how GitHub counts a skipped check. Re-checked on 20 Dec 2026 against the ruleset `protect-main` (`gh api repos/<repo>/rules/branches/main`): the required contexts are exactly `lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`, and all eight are jobs of `ci.yml` that always start, so each reports `success` when not affected. `changes`, `fail-fast` and `report-failure` are not required. Not verified against GitHub's documentation on 20 Dec 2026: `docs.github.com` was not reachable
from the session that wrote this. Before anyone relies on a job-level skip, read "Troubleshooting required status checks" and
"Skipping workflow runs" in the GitHub docs. This design does not need either page to be right.

### Turborepo facts used
- `turbo ls --affected --output json` and `turbo run ... --affected` exist in the installed 2.11.17 (checked with `turbo ls --help`
  and `turbo run --help` on 20 Dec 2026): "Show only packages that are affected by changes between the current branch and `main`".
- The base can be set with `TURBO_SCM_BASE` (named in turbo's own warning, "Please set with `TURBO_SCM_BASE`"); the script also sets
  `TURBO_SCM_HEAD`. That name, and the fact that dependents are included, were confirmed by running the script on simulated merge
  commits (an `@fhr/i18n` change reported `@fhr/i18n, @fhr/mobile, @fhr/web`), not from the docs, which were not reachable from the
  writing session (`turborepo.dev`). Docs to read: https://turborepo.dev/docs/reference/run (`--affected`) and
  https://turborepo.dev/docs/reference/ls.
- Without a resolvable base, turbo warns "unable to detect git range, assuming all files have changed" and lists every package,
  which here means every job runs. That is the fail-safe direction.

## Nightly and `main`
`ci.yml` runs on pushes to `main` and every night at 18:47 UTC (00:17 Asia/Kolkata; the `schedule` trigger). The nightly run
does all eight jobs and never filters; a push to `main` is affected-only since the last green run (see "Affected-only jobs").

### One main run at a time (devops-release, 23 Dec 2026)
All pushes to `main` share one concurrency group with `cancel-in-progress` false. A run that has started is never cancelled.
While it runs, only the newest later push waits: GitHub cancels an older **waiting** run when a newer one joins the group, so a
commit merged in between gets no run of its own. The waiting run covers it, because it diffs from the last green run. Nightly
and manual runs have their own group (the run id).

Consequences:
- A red `main` names the newest commit it tested, not necessarily the one that broke it: read the commits since the last green run.
- `release.yml` cannot assume a commit was tested. Its `build` job runs `scripts/ci/release-green.mjs` (`actions: read`),
  which judges the **newest full** `ci.yml` run on `main` (event `schedule` or `workflow_dispatch`, never `push`, which may
  have tested only what changed) of exactly the commit being released, and fails unless that run succeeded with all eight
  required jobs successful. An older green run does not count while a newer one is red or still running. It also fails if it
  cannot read the API. So a release always needs: Actions, `ci`, Run workflow on `main` (or the nightly run of
  that commit), then start the release. A manual run takes the head of `main`: run it before anything else is merged.
  A manual run on `main` always includes the nightly-tier Android flows and the design screenshots with their font-scale
  checks, whether or not the boxes are ticked.

### Runner minutes, 23 Dec 2026 (measured, then modelled)
Source: job timings of the `ci.yml` runs created on 23 Dec 2026 (`gh api .../actions/runs/<id>/jobs`), 19 completed push runs
and 103 completed pull request runs; 9 runs still running or queued are left out. "After" replays the same runs: one active and
one waiting `main` run, and the job choice of `changes.mjs` from the last green one. It is a model, not a measurement: it
assumes each job takes as long as it did, and that a run's verdict is unchanged.

| | Measured | With these changes (model) |
| --- | --- | --- |
| Push to `main`, runner minutes | 2,421 (19 runs) | 1,050 (11 runs) |
| of which one-run-at-a-time alone | | 1,259 |
| of which affected-only alone | | 2,090 |
| Pull request runs | 7,618 | 7,613 (web shards 2.2 min, failure summary 2.9 min) |
| Total | 10,039 | about 8,660 (14 percent less) |

Affected-only alone saves little because most merges that day changed shared code, CI files or the lockfile. The measured day
used five web shards; there are sixteen now.

When any job fails on `main` or nightly, the `report-failure` job opens an issue titled "CI is failing on main or nightly" with the label
`ci-failure`, or comments on the one already open. The text is the commit, the failed job names and the run link only, never test output.
That job is the only one with `permissions: issues: write`; it uses the built-in `GITHUB_TOKEN` and no secret, and does not check out the code.
Close the issue when the cause is fixed; the next failure opens a new one. The nightly run is also a safety net for anything affected-only
missed on a PR. GitHub disables scheduled workflows in a public repository after 60 days without repository activity (ADR-005, "How a
missed run is noticed"); that applies to this schedule too.

## web-e2e shards (slice 3, 20 Dec 2026)

**Why.** Slice 3 grew the Playwright suite to 849 tests (283 tests in each of Chromium, Firefox and WebKit). One worker, one database: CI run 50599074402 (PR #13)
ran "849 tests using 1 worker" and got through 300 of them in 17.3 min of test time (job start 07:58:03, tests from 08:00:40, cancelled by the 20-minute
job limit at 08:18:14). Chromium alone, 283 tests, took 16.4 min (08:00:40 to 08:17:03), so about 17 tests per minute, 3.5 s a test, with 58 failing tests
that wait out 6 s timeouts. The whole suite would take about 49 min. Setup before the first test was 2.6 min.

**Layout.** `ci.yml` job `web-e2e-shard` is a matrix `shard: [1, 2, ... 16]`, `fail-fast: false`, named `web-e2e (shard i/16)`. Each shard has its own runner, its own
local Supabase stack, stand-in, shim and functions (the same steps as before; workers stay at 1 per database) and runs
`FHR_E2E_SHARD=i/16 pnpm --filter @fhr/web exec playwright test` (see "Shards balanced by time"). A final job named exactly **`web-e2e`** needs all sixteen and fails unless their combined result is
`success`; it is the required status check, so the ruleset does not change (only the owner could change it). The shard names are different strings, so they
are not required checks and a renamed shard never blocks a merge.

**Shards balanced by time, 24 Dec 2026.** Playwright's `--shard` cuts the file list, project after project, into pieces with about the same
NUMBER of tests. The first WebKit piece held the upload and review files (`STORY-014-value-review` 53 tests at 5.3 s, `015-report-page-layout` 4.1 s,
`009-duplicate-file` 3.6 s): shard 9 of run 51465106438 (job 159045083522) was cut off at 16 min with 241 passed, 0 failed, while others took 5.7 to 7 min.
Now the unit is one spec file in one browser, weighted by its measured seconds (`apps/web/e2e-shards/timings.json`), placed heaviest first on the lightest
of the shards (`plan.mjs`). `playwright.config.ts` turns a shard's files into each project's `testMatch`
(documented as `testProject.testMatch`, https://playwright.dev/docs/api/class-testproject#test-project-test-match; read in the type docs shipped with
`@playwright/test` 1.66.1 on 24 Dec 2026, the site itself was not reachable). `--test-list` was not used: its documentation calls test lists best-effort.
The file list comes from `e2e/web` on disk, so a new spec file is planned at once (at the 90th percentile weight of its browser until measured).
`scripts/ci/web-shards.test.mjs` (in `lint-types`) proves with `playwright test --list` that the shards together are exactly the full list, no test twice.

Figures (test step, from the job logs of eight PR and main runs): before, the slowest shard took 9.3 to 15.9 min. With timings from the other seven runs
applied to each run's own test times, the slowest takes 8.2 to 10.9 min (average 6.3 to 8.7). Today's branch is planned at 8.4 min on each shard. The runs
grew from 2106 to 2835 tests; another 35 per cent would be about 11 min planned and about 15 on a slow runner, inside the 16-minute limit. Same twelve jobs,
so the queue is no longer than before.

**Refresh the timings** when a shard passes about 11 min, or after large new specs: save the shard job logs of a few recent green runs as
`<run id>-<job id>.log` (`gh api repos/<owner>/<repo>/actions/jobs/<job id>/logs`), run `node apps/web/e2e-shards/timings.mjs <logs>`, commit the JSON.

**Sixteen shards, 2 Jan 2027.** In run 53234645333 (#229, the website update) the shards took 10 to 15 min and one was cut off at 16. Timings refreshed from that run (without the
cut shard) and run 53230106057 (#228, green): 12.2 min on fourteen shards, 10.7 on sixteen, with room for the tests of the new look. No test was removed or shortened for this.

**Timings refreshed 31 Dec 2026** from the runs 53035349015 (`main`) and 53043147622 (#213), both green: the longest of the fourteen shards is planned at about 11 min. With the old timings and one more spec file the check above 12 min had failed.

**Fourteen shards, 24 Dec 2026, evening.** Run 51602280500 (PR #176): shards 6 and 8 were cut off at 16 min with 223 and 228 passed, 0 failed; the others took 9.5 to 15.1 min.
32 spec files were not in `timings.json` yet and the plan was already 15 min a shard. Slowest new file: `STORY-014-undo-keeps-place`, 33 tests that each sat out the 15 s of a message
(about 210 s in each browser); they now move the page clock instead (about 6 s each; left out of `timings.json` until measured in CI). The timings are rebuilt from this run and run 51589504876. Planned with them: 12.4 min on each of twelve shards
(with that file at its new length), 10.6 on fourteen. The limit stays 16 min. `web-shards.test.mjs` (in `lint-types`) now fails when a shard is planned over 12 min, so this shows before a run is cut off.

**Twelve shards, evening of 23 Dec 2026.** In run 51374766796 (S5-A11, nine shards) the Playwright steps took 5.0, 5.4, 5.7, 7.1, 7.3, 8.9, 10.0, 11.4 min and, for shard 4 (Firefox only: 53 tests of
STORY-014-value-review and 212 others), 16: cut off after 265 passing tests with none failing. The limit stays 16 min; twelve shards bring such a block of tests to about 12 min (estimated).

**Nine shards, later on 23 Dec 2026.** In run 51354265870 (S5-A11) the seven Playwright steps took 6.9, 8.7, 9.0, 12.4, 12.6, 14.8 min and, for the shard that is WebKit only, more than 16: it was cut off
after 310 passing tests with none failing. WebKit needs about 3 s a test here, Chromium about 1.3 s, and shards are split by file, not by time. The limit stays 16 min.

**Seven shards, 23 Dec 2026.** The suite grew with S5-A9, S5-B7, S5-B8 and S5-B9. The Playwright step of 15 shards in three runs with five shards (51293822813, 51291892552, 51297504560) took 460 to 904 s, and shard 4 of #149 (run 51290445234, job 158442742266) was cut off at the 16-minute limit with no failing test. Seven shards bring the expected time to about five sevenths of that (not measured yet: read it from the first runs). The limits stay at 16 and 25 min. This replaces the choice of five shards below.

**Shard time budget, 22 Dec 2026.** The Playwright step limit was 12 min and the job limit 20. Measured from the step timings of five recent green `main` runs (51073837720, 51066655772, 51060018881, 51029718387, 51004104100; `gh api .../actions/runs/<id>/jobs`): 25 shard runs, the Playwright step took 325 to 599 s (median about 430 s; shard 4 was the slowest in four of five runs, about 590 s). Two failed shards, with 378 of 380 tests passed and no failing test, were cut off by the limit: PR #113 job 157692087311 (run 51068347481, shard 4/5, step 733 s, job 909 s) and PR #121 job 157716680617 (run 51076988409, shard 1/5, step 732 s, job 921 s). The same shard on a slower runner took about 1.2 to 2 times the green time, so the limit sat 20 percent above the slowest failures' work. **Chosen: keep five shards, step limit 16 min, job limit 25 min.** A sixth shard was not chosen: every shard repeats about 3 min of setup (the supabase-images step alone is 85 to 90 s), Playwright splits by file so the slowest shard would stay near 590 s, and it would not remove the slow-runner case that caused both failures. Worst case with the new limits is about 3 + 16 + 1 = 20 min. If a shard needs more than 16 min, rebalance by file before raising it again.

**Why five.** 849 tests / 17 per minute is 49 min; at 20 min per job with 2.6 min of setup and a margin, four shards would run about 12.3 + 2.6 + 1 = 16 min,
five about 9.8 + 2.6 + 1 = 13.5 min. Playwright shards by test file, not by test, so shards are not equal; five leaves room for that and for the failing tests that
wait out their timeouts. **These are estimates from one run, not measured shard times: record the real ones here after the first green run** and drop to four if
every shard is under 12 min.

**Other rules.**
- `changes.mjs` gates all seven: the matrix job has a job-level `if` on `needs.changes.outputs.web_e2e`, so a suite that is not affected takes no runner, and
  the `web-e2e` aggregate passes (see "Why the required checks still report").
- `fail-fast` (the cancel job on pull requests) matches failed jobs by `conclusion == "failure"`, whatever the name, so a failed shard cancels the run.
- Reports: one artefact per shard on failure, `playwright-report-shard-i`.
- `playwright.config.ts` `globalTimeout` (20 min) now applies per shard and is far above a shard's run time; its comment about the unsharded suite is stale
  (the file belongs to the web team, so it is not changed here).
- Cost: each shard repeats the 2.6 min setup (Supabase start, build, browsers), so the suite uses about 5 x 13.5 = 68 runner-minutes against 49 before. GitHub's
  documentation on whether Actions minutes are free for public repositories was not checked in this session, so that is **unverified**; do not rely on it.

## Cold versus warm timings (`android` job)
Wall clock of the `android` job, from each run's Timings summary. Cold means no Gradle cache from `main`.

| Run | Gradle cache | Wall clock |
| --- | --- | --- |
| PR #2 runs (slice 1) | cold | 15.7 to 20.8 min |
| `main`, first run (run 50513097732) | cold (nothing saved yet) | 22.9 min |
| PR #8, run 50514203729 | cold (it started before `main` had saved any cache) | 27.4 min |
| PR #11, run 50587110482 (05:40:30 to 05:57:58), no screenshots | warm (Gradle, AVD, pnpm and Turborepo caches from `main`) | **17.5 min** |
| PR #11, run 50585445446, with design screenshots | warm | **18.3 min** |

The warm number is under 20 minutes with and without screenshots, so Maestro is not sharded (ADR-008: only if warm is over 20). These runs were
x86_64-only PR builds. With affected-only jobs, a PR that does not touch the mobile
app, the shared packages the app uses, or the lockfile does not run `android` at all; the full run still happens on `main` and nightly.

## Jobs
Wall clock per job, measured on PR #2 (runs 50491120059 and 50491455295). The `android` time is with cold
Gradle and AVD caches.

| Job | What it runs | Measured |
| --- | --- | --- |
| `lint-types` | `pnpm lint` (ESLint, `fhr/no-literal-strings`), `pnpm typecheck` (Turborepo, all packages), `node packages/i18n/src/check-keys.ts`, `pnpm --filter @fhr/mobile run check:ios-prebuild` (ADR-002 item 8; kept here so it stays out of the `android` long pole) | about 0.5 min |
| `unit` | `pnpm test` (Turborepo `test` in every package: Vitest plain `*.test.ts`, no network, no Docker) | about 0.4 min |
| `db` | Supabase CLI 3.8.0, `supabase start --workdir backend` (migrations applied; unused services excluded), `pnpm db:test` (`supabase test db`, pgTAP), then the real backup and restore run through the local session pooler ("End-to-end proof" below) | about 2.3 min |
| `functions` | `supabase start`, random masked `JOB_SECRET` and `WATCHDOG_SECRET` in a temp env file outside the repo, `supabase functions serve --env-file` in the background, wait until it answers, export `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_DB_URL` from `supabase status -o env`, then `pnpm --filter @fhr/backend test:int` and `pnpm --filter @fhr/ops test:int` | 1.8 to 2.9 min |
| `golden` | `pnpm test:golden` (`@fhr/core`, `vitest.golden.config.ts`). Slice 1 has no golden tests: the config sets `passWithNoTests` so the job passes; remove that flag when the first golden test lands | about 0.4 min |
| `web-e2e` | (slice 2: local Supabase, stand-in, shim and functions first, see "Slice 2" below) build `@fhr/web` with the E2E flag, install Playwright Chromium, Firefox and WebKit with `--with-deps`, `playwright test` with `FHR_E2E_SHARD=i/16` (Playwright config in `apps/web`, tests in `e2e/web`, axe included). Fourteen shard jobs `web-e2e (shard i/16)` plus the required `web-e2e` job that needs them (see "web-e2e shards"). Report uploaded only on failure, one per shard | test step about 11 min per shard, job about 14 (from measured times, see "Shards balanced by time") |
| `android` | (slice 2: local backend, stand-in and shim, E2E build flags, slice 2 flows in the English boot; the backend stays up for the pseudo boot; see "Slice 2" below) JDK 17, Android platform and build tools, KVM udev rule, `prebuild:android`, `build:apk` (Gradle release), `zipalign -c -P 16 -v 4` (16 KB), `check:apk` (aapt2: target SDK 36, permission allowlist, cleartext, only our link schemes, no development-client component), signature check (the APK is already signed with the Expo template's public debug key; a throwaway key is only the fallback for an unsigned build), Maestro 2.14.0, emulator API 36 (AVD snapshot cache), flows STORY-095-api36-smoke, STORY-091, 067, 085 and 078 on the first emulator boot (then design screenshots), then STORY-093-pseudo-locale (quarantined, issue #3) on a second emulator boot (snapshot load, `-no-snapshot-save`) where the script sets `persist.sys.locale` to en-XA as root and does a full `adb reboot`, then waits for `sys.boot_completed` (no zygote restart; `-prop` is rejected by the emulator, run 50527547723) (a per-app locale does not survive the flow's clearState). Maestro output and the screenshots of the synthetic screen are uploaded on every run and kept 7 days | Cold Gradle cache 15.7 to 27.4 min (Gradle 11.6 to 16.4 min). Warm 15.3 min (PR #12, run 50589123910) and 17.5 min (PR #11), both measured with the caches hit; the earlier 22.4 min (PR #9, run 50524982072) is stale. The two always-on STORY-100 flows add about 2.5 min, so a PR should stay under 20 min: check it on the first green slice 3 run and record the number here. The long pole; see "Budget risk" |
| `security` | `check-repo-hygiene.mjs` (protected tests present, no private or key files, synthetic fixtures, migration file names, and README.md names every package and isn't the starter-kit text), `secret-scan.mjs`, `pnpm audit --audit-level high --prod`, `check-licenses.mjs`, CodeQL `javascript-typescript` | 1 to 1.3 min |

### Why these choices in `security`
- Secret scan: a small Node script over `git ls-files`, using the same patterns as `.claude/hooks/pre-guard.mjs`
  plus a few more (GitHub fine-grained tokens, Google OAuth client secrets, Slack tokens, database URLs with a
  password and a real host). Reason: no download or licence, runs in under five seconds, and I could test it
  here against the real tree (it passes) and a seeded failure (it fails and prints no secret text). Limit: no
  entropy detection and no history scan. If the owner wants more, add gitleaks as a pinned binary with a
  checksum (v8.30.1, linux_x64 sha256 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`
  per the GitHub release asset digest, 19 Dec 2026) and expect to tune an allowlist for the fake URLs in `ops/test`.
- Licences: `pnpm -r licenses list --prod --json` (without `-r` it listed only the root package, so the check passed on nothing until 28 Dec 2026; an empty list now fails), every package must have an SPDX expression satisfied by the
  allowlist in `scripts/ci/check-licenses.mjs` (MIT, ISC, BSD-2/3, Apache-2.0, 0BSD, BlueOak, CC0, Unlicense,
  Zlib, Python-2.0, CC-BY-4.0, MIT-0). Anything else fails until the team lead adds a reviewed exception. The only one is `lightningcss` (MPL-2.0), a tool of the build computer that is in neither app.
- Protected-test integrity: every path in the protected lists (`.claude/protected-tests.txt` and every `.claude/protected-tests.d/*.txt`, see "Protected list: one file per story") must exist and be tracked. The job
  also fails if anything under `private-fixtures/`, an environment file or a key file is tracked, or a
  `fixtures/**/expected.json` lacks `"synthetic": true` (TEST_STRATEGY section 13). It cannot detect an edited
  protected test; that is the team lead's review and the hook.
- Audit: `pnpm audit --audit-level high --prod`. Registry outages fail the job (no `--ignore-registry-errors`):
  re-run it.
- CodeQL is skipped on pull requests from forks and from Dependabot (their token is read-only, the upload
  would fail) and runs on `main` and on same-repository PRs.
- CodeQL does not send its database to GitHub (`upload-database: false`). On 25 Dec 2026 the `security` job on `main` (job 160109907544) had its results uploaded after about 80 s, then hung in that optional
  step until the 8 min job limit. The step runs only on `main` and nothing here reads the copy (it is for queries run from outside, over the API). Read in the action's source at the pinned commit: the input is
  used in one place, after the results are uploaded and the scan cache for pull requests is saved, so alerts, a failing scan and that cache are unchanged. Check this again when the action is updated.

## Pinned actions (looked up 19 Dec 2026 with the GitHub API, annotated tags dereferenced)
| Action | Version | Commit SHA |
| --- | --- | --- |
| actions/checkout | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | v7.2.0 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| pnpm/action-setup | v6.1.1 | `73e46992e05b19abd31f2f3c20e0e7370d762115` |
| actions/cache | v6.1.0 | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` |
| actions/upload-artifact | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| actions/setup-java | v6.3.0 | `d1374f8ac74474200d16ef8ecee22c7ae7a51880` |
| gradle/actions (setup-gradle) | v6.5.0 | `e8fca55a592a1b6a1217db26eec54c8faaf5aceb` |
| ReactiveCircus/android-emulator-runner | v2.38.0 | `a421e43855164a8197daf9d8d40fe71c6996bb0d` |
| supabase/setup-cli | v3.2.0 | `689adcfb80d947100a1eab127289b97d1fb07b13` |
| github/codeql-action (init, analyze) | v4.39.7 | `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` |

ADR-001 versions re-checked: checkout, setup-node, pnpm/action-setup and the emulator runner are still the latest
releases. For `github/codeql-action` the "latest release" endpoint returns a CodeQL bundle, so v4.39.7 is the
newest tag by the tags list (not independently confirmed as the newest release).

Other pinned tools: Supabase CLI 3.8.0 (ADR-001), Maestro CLI 2.14.0 (`maestro.zip` sha256
`8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500`, the GitHub release asset digest; the job
verifies it before unzipping), Temurin JDK 17, Android platform 36 and build tools 36.0.0 (until
`apps/mobile/README.md` says otherwise). Maestro's own docs were not checked for emulator support (ADR-001 lists
that as unverified); the first run answers it.

## Environment variables you may need to change (top of `ci.yml`)
| Variable | Value | Notes |
| --- | --- | --- |
| `ANDROID_API_LEVEL` | `36` | Single switch for the platform and emulator. Set `34` only by OD-017 (Maestro cannot drive 36) and say so in the PR. The AVD cache key includes it. |
| `ANDROID_BUILD_TOOLS` | `36.0.0` | Must be 35.0.0 or newer for `zipalign -P 16`. |
| `JAVA_VERSION` | `17` | |
| `MAESTRO_VERSION`, `MAESTRO_ZIP_SHA256` | `2.14.0`, see above | Change both together. |
| `SUPABASE_CLI_VERSION` | `3.8.0` | |

## Caches
| Cache | How | Key |
| --- | --- | --- |
| pnpm store | `actions/setup-node` with `cache: pnpm` | lockfile hash |
| Turborepo (typecheck and build only; tests are never replayed from the cache, `turbo.json`: a package's hash does not see changes in the packages it tests with) | `actions/cache` on `.turbo` | `turbo-<os>-<job>-<sha>`, restore by job prefix |
| Gradle | `gradle/actions/setup-gradle` | managed by the action; read-write on `main`, read-only on PRs |
| AVD snapshot | `actions/cache` on `~/.android/avd/*` and `~/.android/adb*`, built by a first emulator run on a miss; saved only when that run succeeded and shut down by itself ("The AVD set-up boot") | `avd-<os>-api<level>-google_apis-x86_64-v2` (bump `v2` to force a rebuild) |
| Playwright browsers | `actions/cache` on `~/.cache/ms-playwright` | Playwright version from `pnpm-lock.yaml` plus the browser list (see "Playwright browser cache") |
| Supabase images | `actions/cache/restore` and `/save` on a `docker save` tarball, written by the `supabase-images` job and restored by `.github/actions/supabase-images` | `supabase-images-v1-cli<CLI version>-<hash of backend/supabase/config.toml>-node<hash of scripts/ci/node-image.txt>` (bump `v1` to force a rebuild) |

Turborepo results are not reused: `test`, `typecheck` and `test:int` set `"cache": false` in `turbo.json`, and
`scripts/ci/changes.test.mjs` fails if a task with a verdict does not. Turborepo hashes a package's own files and its
declared dependencies only, and our tests and type checks read more (other packages, fixtures, docs,
`tsconfig.base.json`), so a replayed result can hide a failure (23 Dec 2026).

GitHub scopes caches by branch: a PR can read caches written on `main` but not on other PRs. The first run
after a cache change is cold; the `push` to `main` run seeds the caches the next PRs use. GitHub evicts caches
after 7 days unused and keeps about 10 GB per repository (not re-verified today); the AVD and Gradle caches are the large ones.

### Supabase image cache (run 50602616290)

**Problem.** `db`, `functions`, the five `web-e2e` shards and `android` each run `supabase start`, so one run pulled the same ten or so images from
`public.ecr.aws` eight times. Shard 4 of PR #13 failed with `Error response from daemon: error from registry: Data limit exceeded` (exit 78).

**Fix (option a, a pull-once cache).** A job `supabase-images` (not a required check; it runs when any of the four consumers runs) looks up the cache entry. On a miss
it runs `scripts/ci/supabase-images.sh seed`: a full `supabase start` (with the retry below), `supabase stop`, then `docker save` of every
`public.ecr.aws/supabase/*` image into one tarball, saved with `actions/cache/save`. Every consumer `needs` that job and, before its own start, runs
`.github/actions/supabase-images`, which restores the tarball and `docker load`s it, so `supabase start` finds the images locally. The key holds the CLI version (the CLI pins
the image tags) and the hash of `config.toml` (`db.major_version` picks the postgres image). The tarball holds every image of a full start, which is a superset of
what the excluded starts (`-x studio,...`) need; extra images only cost load time. The consumers keep `if: ${{ !cancelled() }}`, so a failed or skipped
`supabase-images` job never blocks them: the seeding step has `continue-on-error`, a cache miss is not an error, and the consumer then pulls as before.
It adds the seeding job's start-up (about half a minute on a hit) to each consumer's critical path; a cold run adds the one pull.

**No pulls from Docker Hub in the jobs (job 159136939119, `auth.docker.io/token: 403`).** The one Node image a job runs a container from (`scripts/ci/node-image.txt`, pinned by digest) is saved in the same tarball and run by a local tag, and the `supabase-images` job also fills the MinIO image cache before the jobs that use it start. Only on a cache miss does a job pull (`scripts/ci/node-image.sh`, `minio.sh`), with up to four tries and a doubling delay (`retry.sh --tries`); self-test `test-node-image.sh`. Still pulled from Docker Hub each run: the `postgres:17` service of the monthly `restore-test.yml`.

**Retry.** `scripts/ci/start-supabase.sh` retries up to twice, after 60 s and then 180 s, only when the output has `error from registry: Data limit exceeded`
(it stops and removes the half-started containers first; layers already pulled stay). Any other error is not retried. The existing single retry for a port bind error is unchanged.
Self-test: `scripts/ci/test-start-supabase.sh` (a fake `supabase` and `docker`; run in `lint-types`): 7 cases pass.

**Size, and what is not verified.** The image list seen in run logs with CLI 3.7.0 was (3.8.0 moves some of them, see "CLI 3.8.0"): postgres 17.12.0.009, gotrue v2.199.0, postgrest v16.8, storage-api v1.112.4,
kong 2.8.1, supavisor 2.10.6, studio, logflare 1.50.15, vector 0.58.0-alpine, edge-runtime v1.82.0, realtime v2.191.0, mailpit v1.31.3, postgres-meta v1.1.1. I could
not pull them or measure a tarball in this session (no registry access), so **the cache size is unmeasured**: the seeding job writes the image list and tarball size to its job summary on
the first run; record the number here. The repository limit of "about 10 GB" and 7-day eviction quoted under "Caches" is **not re-verified**: docs.github.com is not
reachable from this session, so I could not cite GitHub's current limit. The Docker images are large next to the AVD and Gradle caches, so check the total
against the limit after the first run: an evicted entry is only a cache miss.
`actions/cache/restore` and `actions/cache/save` are used at the same commit as `actions/cache` v6.1.0; that those sub-actions exist at that commit
was not checked (GitHub was unreachable), so the first run is the proof.

**The CLI falls back to other registries by itself (31 Dec 2026).** Read in the installed CLI 3.7.0: for each image it first looks for a local copy, then pulls from `public.ecr.aws/supabase`, then
`ghcr.io/supabase`, then Docker Hub (`supabase/`, and five images under their own names, such as `kong`), each up to 3 times (4 s and 8 s apart). 3.8.0 is compiled; its log shows the first two in that order. On the first run with 3.8.0 (52902362662) the cache was
empty and `public.ecr.aws` answered "Data limit exceeded", so two jobs got the images from `ghcr.io`: the seeding job then found "no public.ecr.aws/supabase images", and `guard.sh` refused the Auth container in
`web-e2e` (job 163781200602). Both now know the three names (`scripts/ci/image-registries.test.mjs`), so a cache with images from any of them is saved and used. No setting is changed: the CLI's own order stays.
**Open:** if the cache turns out too big or too fragile, check the CLI's configuration reference for an image-registry setting and re-evaluate.

## Timings (how to measure the 20-minute budget)
Each job ends with a "Timings" table in its run summary (Actions run page, "Summary"). The `android` table
shows the emulator boot time ("emulator booted" row, measured from the end of the AVD step to the first line of
the Maestro script) and each flow's time. After the first three runs, replace the estimates above with these numbers,
and lower the `android` `timeout-minutes` from 25 to 20.

## Update, 20 Dec 2026: fail-fast, port checks, x86_64 only on pull requests (owner approved)

### `fail-fast`: stop a failing PR run early (CHANGED 23 Dec 2026: now opt-in with the label `fail-fast`; see "One round, every failure" below)
- **Label `no-fail-fast`** (for draft integration PRs while tests are being fixed; remove it before merge): with it on the PR, the `fail-fast` job is skipped, so a failing job cancels nothing and every job in the run reports. Adding the label starts a new run (the `labeled` trigger), and the label is read when the run starts.
- A ninth job, `fail-fast`, **not a required check** and **only on `pull_request`** (`if: github.event_name == 'pull_request'`). It has no `needs`, so it starts with the others, no checkout and no secrets, and `permissions: actions: write` and nothing else.
- Every 20 s it reads `gh api repos/$REPO/actions/runs/$RUN_ID/jobs` with `github.token`. When any other job has `conclusion == failure` it prints which job failed and runs `gh run cancel $RUN_ID`. It exits quietly when every other job has completed without a failure. Its own limit is 30 minutes.
- `actions: write` is on this job only. The jobs that touch the stand-in or the trust shim keep `permissions: {contents: read}` (the STORY-085 guard test in `ops/test`), and `fail-fast` contains neither.
- It ignores the `changes` job when it looks for a failure: if `changes` fails, every job runs instead of the run being cancelled.
- On `main`, nightly and manual runs it does not run, so those runs show the full picture. Fork and Dependabot pull requests get a read-only token: the cancel is refused, the job prints a warning, and the run goes on as before.
- Cancelling marks the other jobs as cancelled; the run stays red because the job that failed stays failed.

### `scripts/ci/check-ports.sh`: ports before the stack starts
Run 50578273138 failed on fresh `ubuntu-latest` runners with "address already in use" (the stand-in on 54990 in `web-e2e`, Supabase's inbucket on 54324 in `functions` and `db`). `scripts/ci/start-supabase.sh` (used by `db`, `functions`, `web-e2e` and `android` instead of a bare `supabase start`) runs this check first.
- Ports: 54320 to 54327 and 54329 (Supabase CLI defaults in `backend/supabase/config.toml`, including 54325 and 54326, the commented inbucket mail ports), 8083 (function inspector), 54990 (the stand-in), 54991 (the S3 stand-in, MinIO), 4173 (web preview), 19000 and 54399 (the backup test's MinIO and restore database). Keep the list in step with `config.toml` and the scripts.
- For each taken port it prints the holder from `ss -ltnp` (process name and pid, nothing else). It stops the holder only if it is ours: a container named `supabase_*`, `fhr-standin*` or `fhr-minio*` (`docker rm -f`), or a process whose command line names `standin-oidc.ts` (kill). Anything else fails the job with `::error title=Port <n> is in use::` naming the port and the process. It re-checks after stopping something, and fails if `ss` is missing. Tested here with a stub `ss` for the "not ours" path; the container and kill paths and real `ss` output are untested (no `ss` or Docker in this session).
- **Cause found (run 50584763651, `web-e2e`):** the check ran at 05:13:40 and found all 14 ports free; at 05:14:36, 11 s after "Starting database...", `supabase start` failed with `failed to bind host port 0.0.0.0:54322/tcp: address already in use`. Every port we bind (54320 to 54329, 54990, 4173, 19000, 54399) lies inside Linux's ephemeral source-port range (default `net.ipv4.ip_local_port_range` 32768 to 60999). While the stack's images are pulled and its containers start, an outgoing connection can be given one of these as its local port, and `bind()` then fails for as long as that connection lives. A check of listening sockets cannot see that, which is why the check passed. The earlier failures fit: 54324 and 54990 in run 50578273138, both within seconds of "Starting containers...". This is the most likely cause from the logs; the connection that held 54322 was not captured, so it is not proven.
- **Fix:** `check-ports.sh` now reserves our ports with `sysctl net.ipv4.ip_local_reserved_ports` (the kernel then never picks them as source ports; an explicit `bind()` still works), and also waits up to 60 s for a connection that already uses one of them as its local port. `start-supabase.sh` adds diagnostics after a failed start (`docker ps -a`, `ss -tanp` for our ports, the port range) and **one** retry, only when the output has the exact `failed to bind host port ...: address already in use` error (`supabase stop --no-backup`, remove `supabase_*` leftovers, check the ports, start again). Any other failure, and a second bind failure, fails the job. Tested here with stub `supabase`, `docker` and `ss` programs for the retry, the second failure, another error and success; the reservation was set and read back with real `sysctl`. Not tested on a runner.

### Android: x86_64 only on pull requests
- On `pull_request` the Gradle release build uses `-PreactNativeArchitectures=x86_64` (the emulator's ABI); on `main`, nightly and manual runs it keeps `x86_64,arm64-v8a`. The step calls `./gradlew assembleRelease ...` with the list taken from the event, the same command as `build:apk` in `apps/mobile/package.json`; keep them in step.
- The 16 KB checks (`zipalign -c -P 16` and `check-elf-alignment.sh`) still run on whatever libraries are in the APK: on a PR the x86_64 ones, which also need 16 KB alignment, so the check stays meaningful. The arm64-v8a libraries are checked on `main` and nightly only. **arm64 problems now surface after merge, not on the PR (owner decision, 20 Dec 2026).**
- Checked for pinned ABI lists or library counts: no test, `check-target-sdk` or script pins them. `check-elf-alignment.sh` counts the libraries it finds and fails only on zero or on a misaligned one. Since 1 Jan 2027 it judges every folder but `armeabi-v7a`: only the release build has that one, its libraries are linked for 4 KB, and the 16 KB rule is for 64-bit devices (release run 53165378226 stopped there); the "48 native libraries" figure appeared in a log line only. No protected test needed a change.
- Time saved: not measured; the next PR run gives it (Timings table, "gradle build").

## Budget risk (the `android` job)
Measured on PR #2, all with a **cold Gradle cache** (the Gradle cache is written on `main` only, so a PR branch stays
cold until `main` has run): 15.8, 17.2, 15.7 and 20.8 min per run. The Gradle release build alone took 11.6 to
16.4 min, and once passed a 15-minute step limit (run 50495542435). Cold runs can pass the 20-minute budget. AVD creation took 1.7 min once and is cached since (restore
about 0.5 min); boot, the locale switch and both flows took about 1.5 to 3 min before the second boot existed; the second boot plus the reboot add an estimate of 2.5 to 5 min (the first version, a 40 s second step, measured in PR #10 run 50527547723, but that one never booted past the property check; re-measure with the reboot in the timing table). The AVD cache is saved only on a miss, before either boot, and the pseudo boot passes `-no-snapshot-save`, so en-XA never reaches the cache.
**Warm-cache time is not measured yet**: the first PR after slice 1 merges measures it. If a warm PR run is over
20 minutes, the team lead takes it to the owner with options. Levers, in order:
1. Warm caches (Gradle on `main`, AVD snapshot): built in; the size of the saving is what the first warm run shows.
2. Two ABIs only (`x86_64` for the emulator, `arm64-v8a` for phones and the 16 KB check): done in `build:apk`.
3. Build only when `apps/mobile`, `modules/`, `packages/*` or the lockfile change, and otherwise reuse the last
   `main` APK (TEST_STRATEGY section 12).
4. ADR-008's fallbacks: shard Maestro, or run the emulator on `main` only. Splitting the job would rename the
   required check, so either stays inside the `android` check.
The job limit (30 min) and the Gradle step limit (20 min) are safety nets, not the budget.

## Facts used by the Android jobs that I could not verify offline
- `supabase start -x ...` service names in the `db` job and the `PUBLISHABLE_KEY` / `ANON_KEY` / `API_URL` / `DB_URL`
  names printed by `supabase status -o env` in the `functions` job: both are from memory of CLI 2.x. A wrong name fails
  loudly (the job checks the variables are non-empty); fix on the first run.
- `maestro.zip` unzips to `maestro/bin/maestro`.
- `build:apk` is assumed to leave one APK under `apps/mobile/android/app/build/outputs/apk` (the job fails with
  a clear message otherwise) and to need no secrets. If it produces an unsigned APK, the job signs it with a key
  generated in the job and deleted after; the release key is never used in `ci.yml`.

## Slice 2: local backend, the CI-only Google stand-in, and the release artefact check

Contract: `docs/testing/SLICE2_ACCEPTANCE.md` section 7 and the guard test `ops/test/STORY-085.standin-not-in-prod.test.ts`.

### What starts in which job
| Job | Local Supabase | Stand-in | Trust shim | Edge Functions served | Build flag |
|---|---|---|---|---|---|
| `functions` | full `supabase start` | yes | yes | yes, log in `FUNCTIONS_LOG_FILE` | none |
| `web-e2e` | `supabase start -x studio,mailpit,imgproxy,realtime,postgres-meta` | yes | yes | yes | `VITE_E2E_STANDIN=1` on the web build, plus `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `android` | same exclusions as `web-e2e` | yes | yes | yes | `EXPO_PUBLIC_E2E_STANDIN=1`, `EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` on prebuild and Gradle |
| `db`, `security`, others | `db` only, as before | no | no | no | none |

The pseudo-locale boot (second emulator step, quarantined, unchanged from PR #10) signs in as member "sister", re-seeded as a joined member before that flow (see the table below), so the local backend, the stand-in and the Edge Functions keep running between the two boots, and the E2E APK is reinstalled by the script on that boot.

### Android job: measured time and how the invite link opens
- **Measured** (PR #11, run 50565142289, all 8 checks green): the `android` job took **23 min 48 s** with a cold Gradle cache (the Gradle build itself 13 min 14 s). That is over the 20-minute budget; the split proposal above stands and waits for the team lead.
- **Invite link and the chooser:** the Maestro invite flows open `http://10.0.2.2:4173/join#t=...`. Android's package manager does not let `10.0.2.2` be selected as an app link for the app (`pm set-app-links-user-selection` is tried and reported), so the link goes through Android's chooser (`ResolverActivity`) and the flow picks the app. `run-maestro.sh` prints what the link resolves to and **fails the harness** if it is neither `ResolverActivity` nor `dev.fhr.app/.MainActivity` (for example a browser). The follow-up is a hostname mapping so the link can be a verified app link, which also needs an E2E-only manifest change (app config, not CI).
- The pseudo boot sets the stand-in identity to `sister` itself before it seeds her and runs STORY-093.

### Maestro start failures: driver warm-up and start-only retry (both boots)
Three of about 14 runs failed the first flow within 2 to 3 s with no `maestro.log`, no crash, no JS error and the launcher in front, some with `adb: device offline`: Maestro's on-device driver never started. That is a harness flake, not a test result. `run-maestro.sh` handles it in two ways, in both the English and the pseudo boot:
1. **Warm-up before the first flow** (in the pseudo boot it runs a second time after the reboot, because the reboot kills the driver the first warm-up started) (`warm_up_driver`, after the install and the app-links step): `adb wait-for-device`, wait for `sys.boot_completed=1` (up to 120 s), then `timeout 60 maestro hierarchy`. If that fails (UNVERIFIED that Maestro 2.14.0 has `hierarchy`), a one-step inline flow that only launches `com.android.settings` is tried, also with a 60 s limit. A failure is a `::warning`, never a job failure. The time taken is in the log and in the job's Timings table ("maestro driver warm-up").
2. **Start-only retry** in `run_flow`. Maestro 2.14.0 leaves **no `maestro.log` even for a real failure** (N1 negative proof, job 156032157177), so the log is not the signal. The signal is the failure **reason** in the JUnit file `run_flow` already writes (`<flow>.xml`): a flow that started and failed has one (`[Failed] STORY-091 ... (No visible element found: ...)`), a driver-start failure has none (`[Failed] STORY-095 ... (2s)`). `maestro_never_started` in `scripts/ci/maestro-start-failure.sh` says "retry" only if the flow ran **under 10 s** (the flow's own time in the JUnit file, not the wall clock, which includes Maestro's 15 to 30 s start-up; run 50581779581 had a 2 s flow in about 30 s of wall clock) and either the XML is missing or its `<failure>` has neither a non-empty `message` attribute nor any text. Anything unclear (a failure with a reason, 10 s or longer, no `<failure>` element, an unreadable duration) means **no retry**. A retry prints `::warning title=Maestro did not start::retrying <flow> once`, runs the flow once more, and is written to the job summary and to `start-retries.txt` in the Maestro output artefact. A flow that failed with a reason is never retried (TEST_STRATEGY 14). The decision has a self-test, `bash scripts/ci/test-maestro-start-failure.sh` (a message in the element, a message in the attribute, empty messages, a missing file, long runs, no `<failure>`), which runs in the `lint-types` job.
   **Third rule (run 50609486724):** a flow that ran under 10 s, whose JUnit file has a `<failure>` with any message, is also retried once when the resumed activity at the failure is not `dev.fhr.app` (the launcher was in front: the app never launched). An unknown foreground never triggers it, and a failure with our app in front is never retried. `dump_diagnostics` now prints the JUnit `<failure>` element, redacted.
**Fourth rule: the device connection was lost (22 Dec 2026).** Two more failures were not driver-start failures. Job 157401862000 (run 50984897129): STORY-058 failed after 243 ms, our app in front, with `io.grpc.StatusRuntimeException: UNAVAILABLE` caused by `Command failed (tcp:44251): closed`. Job 157362276136: the first flow failed after the warm-up had passed 25 s earlier, with `Command failed (host:transport:emulator-5554): device offline`. Both are the adb transport under Maestro, below anything a flow asserts. What changed in `run-maestro.sh` and `maestro-start-failure.sh`:
- `ensure_device_online` before every flow attempt: `adb get-state` must say `device`; otherwise `adb reconnect offline` and up to 30 s of waiting, then the flow runs anyway (a warning says so). `adb get-state` and `adb reconnect` could not be checked against adb's own documentation from the sandbox (the Android sources and `dl.google.com` were not reachable, and developer.android.com/tools/adb does not list them); both are long-standing adb commands and every call is non-fatal.
- `maestro_driver_lost <junit> <maestro.log>`: retry once only if this attempt's `maestro.log` has `io.grpc.StatusRuntimeException: UNAVAILABLE` **and** an adb transport cause (`Command failed (tcp:N): closed` or `(host:transport:...): device offline`), **and** the JUnit failure text has none of `Assertion is false`, `Element not found`, `No visible element`, `Text matching`, `not visible`, `Unable to launch`. Unclear means no retry. At most once per flow and `MAESTRO_DRIVER_LOST_MAX` (default 3) per job, so a dying emulator still fails the job. Before the retry the driver is warmed up again.
- The retry is logged (`::warning title=Maestro driver connection lost::`, read by the flake ledger as `maestro driver-lost retry`), goes into the job summary and into `start-retries.txt`, and the pseudo-boot PASS line says "NOT a clean run" as for a start-retry. Self-tested in `scripts/ci/test-maestro-start-failure.sh` (10 cases, including every refusal).
- **Fifth change, 22 Dec 2026: bounded recovery of an offline emulator** (`adb_recover` in `run-maestro.sh`). Maestro got `UNAVAILABLE` because emulator-5554 went `device offline` during `launchApp`: PR #94 job 157685628273 (STORY-100-under-18, 13:53:54Z; the one retry ran at once, and failed on an assertion because the flow had already changed the seeded state) and PR #113 job 157709044459 (STORY-078, 14:29:00Z; the retry passed). `adb_recover` runs `adb reconnect offline`, `adb reconnect`, `adb wait-for-device` (60 s limit) and polls `sys.boot_completed` (up to 40 s), each call under `timeout` and inside the adb shim's own limits (adb-bounded.sh), at most about 2 min, never failing the job. It runs before the existing single retry of a flow (driver-lost path and start-retry path, in place of the unbounded `adb wait-for-device`) and when `ensure_device_online` still sees no device after 30 s. The retry rule is unchanged: once per flow, `MAESTRO_DRIVER_LOST_MAX` per job, never for an assertion. No flow or test changed. Ledger: the recovery prints `::warning title=adb device recovered::` (counted as `adb device recovery` in the retries table) or `::warning title=adb device not recovered::` (a failed job with that annotation is classified `maestro-driver`, infrastructure). Not verified on a runner. Limit that stays: a flow that changed the seeded state before the device dropped can still fail its retry on an assertion (the #94 case); that failure is then reported as a failure, not hidden, and needs a re-seed step in the harness (not done: it would touch the flow order).
- **The 40-minute step limit on 22 Dec 2026 is a hang, not growth; the limit is unchanged.** PR #94 job 157769786176 (run 51067886803) and PR #121 job 157769799079 (run 51076988409): every flow passed, the last line is `ok: STORY-001 upload flows` at 15:44:29Z, nothing is printed for the next 27 minutes, and the step was stopped at its limit at 16:11:42Z (it ran 2400 s). The flows themselves took about 12 min (start 15:32:37Z to 15:44:28Z). Measured step time of "Boot the emulator and run the English flows" on six recent green `main` runs (51073837720, 51066655772, 51060018881, 51029718387, 51004104100, 50993402326): 670 to 810 s (11 to 13.5 min), whole `android` job 1685 to 2151 s (28 to 36 min). Raising the limit would only make a hang cost more, and splitting the flows into two jobs would repeat the 10-minute setup (Gradle build, emulator) for no gain. The code that runs after that line is in PR #94's `scripts/ci/s5a7-checks.sh` (the staged device checks `a7_stage`, the canary seed and flow, the lock-across-picker flow and the instrumented intake tests, none of which is on `main`); #121 is stacked on it. One of those calls does not return and has no time limit of its own. The fix belongs to PR #94: put `timeout` on the seeds (`node e2e/support/seed-s5a.ts`) and on each Gradle or device call there, and print the step name before each so the next hang names itself.
- **Not part of this:** job 157356401648 also printed `adb: device offline`, but that line is the emulator action's own boot poll right after the snapshot load (it printed `1` two seconds later and the run went on). Its real failure was `STORY-001 three photos, one document (Android)`: `Element not found: Text matching regex: fhr-photo-1.jpg`, an assertion, which no rule here retries. That one needs its owner, not CI.
- Retry or fix: the device connection is a **retry** (the emulator and adb are outside our control; the flake ledger shows how often); the offline device between warm-up and flow is a **fix** (`ensure_device_online`), and the Edge runtime and apt items above are fixes and a bounded retry respectively.

**Fifth rule: the Maestro driver did not start up (25 Dec 2026).** Job 160083071779 (STORY-091-consent): `maestro.MaestroDriverStartupException$AndroidDriverTimeoutException`, no JUnit file, no `commands-*.json`, and `maestro.log` ends at "Selected device". Maestro 2.14.0 waits 15 s for its driver (`SERVER_LAUNCH_TIMEOUT_MS`, `AndroidDriver.kt` at tag `cli-2.14.0`, read 25 Dec 2026), so the under-10-s rule never saw it. `maestro_driver_startup_failed` retries once only if the exit code is Maestro's own failure (not 0, below 124), there is **no** JUnit file, and this attempt's console output names that class. `run_flow` therefore copies the console output through `tee` (stderr joins stdout in the log; exit code and time limit unchanged). It shares the budget of the lost-connection retry (`MAESTRO_DRIVER_LOST_MAX`, 3 together). Recovery, warm-up and `RETRY_SEED` come first; the retry is in `start-retries.txt`, the job summary and the flake ledger (`maestro driver-startup retry`). Not covered: flows that driver scripts (`e2e/mobile/*.sh`) start through the `maestro` shim, and direct `maestro test` calls in `run-maestro.sh`; they have no retry of any kind.

**The warm-up waits for the driver (29 Dec 2026).** Job 162341141361 (STORY-107-value-rows, `main` on 90dd97a8): the driver did not start within Maestro's 15 s; the recovery's warm-up asked twice in 9 s and got no answer; the one retry then ran at once and ended after 141 ms with "Device server died". No step of the flow had run in either attempt. The diagnostics after it got an answer from the driver 9 s later. `warm_up_driver` now asks again every 5 s until the driver answers, for up to 150 s (`WARM_UP_FOR`), before the first flow and before each retry. Which flows are retried, once per flow, and the budget of 3 are unchanged. Why the driver was away for about 40 s is not known: the log does not show it.

**A retry of a flow that goes on from an open screen (31 Dec 2026).** Job 164032255184 (`android (check-notices)`, `main` on ee8b4782): the connection to the emulator dropped 236 ms into the "save error" flow of the check notices, before any step had run. The runner recovered it and tried once more, as it should, but its warm-up ends with a press on Home, and this flow starts on the screen the flow before it left open. The retry waited 60 s for "Yes" in front of the launcher and could not pass. Twelve flows start that way. For them the warm-up before a retry now leaves the app where it is: it only asks the driver (`maestro hierarchy`), opens nothing and does not press Home. The app is not sent away and brought back either: several of these flows check that an open app reacts at once to dark mode or to the network, and an app that only catches up when it returns would pass a retry it should fail. If the app is gone, the retry fails. Such a flow is run again only if it had not acted yet (no tap, typing or swipe had started), because a second run would start from what the first one left. `flow_opens_app` finds these flows by reading the flow and its subflows (no `launchApp`, no `openLink`), so a new one needs no list. What remains: the recovery and the warm-up give the app extra time (8 s in this job, minutes at worst), so an app that reacts late could pass the retry; the first attempt had seen no fault by then. No flow is retried that was not before, and once per flow and the budget of 3 are unchanged. Not known: why the connection dropped. Not seen yet on a runner: such a retry (the tests in `run-maestro.test.mjs` use a stand-in phone).

**Resets and an open app (31 Dec 2026).** Job 163675110082: the reset before the STORY-117 flow ended with `ERROR: deadlock detected`. A reset truncates the family tables; an app that is still open can be reading them, and the two lock each other out (the log does not name the other side; the app of the flow before was open). Every reset in `run-maestro.sh` and `s5a7-checks.sh` now follows `stop_app`; `scripts/ci/test-reset.test.mjs` fails when one does not. The driver scripts of 009, 010 and 011 reset between their own flows, so `psqlDb` also runs the reset again, at most 3 times in all, only for the statement that truncates the family tables and only on that error, with a `::warning title=Test reset ran again::`. A warning that comes back often means an app or a request is left running: find it, don't raise the 3.

**Limits tightened (25 Dec 2026, qa-lead review).** All three retries (did not start, connection lost, driver did not start up) draw on that one budget of 3 per `run-maestro.sh` run. When it is used up, no flow is run again and the job goes red. For the two start failures `::error title=Maestro driver retries used up::` names the flow (the ledger counts it as a `maestro-driver` failure, not as a retry); a lost connection has no such line. The lost-connection retry also refuses exit codes of 124 and above: a flow killed at its time limit can be a hang of the app.

- **Issue #3 clean-run count:** a pseudo-locale pass that needed a start-retry is reported as `PASS (after a Maestro start-retry: NOT a clean run, do not count)` in the job summary. Count only plain `PASS` lines towards the 10 clean runs that un-quarantine STORY-093.

### Android design screenshots (evidence, not tests)
**On request only (owner decision, 20 Dec 2026).** They added about 2.5 min to the `android` job (run 50581779581: 20.1 min), so they run only when `DESIGN_SCREENS=1`, which `ci.yml` sets when:
- the pull request has the label **`design-screenshots`** (adding the label starts a run: the `pull_request` trigger includes `labeled`; any label starts a run, and a new run replaces one still in progress), or
- the workflow is run by hand (**Actions, ci, Run workflow**) with the box **"Take the Android design screenshots"** ticked (`workflow_dispatch` input `design_screens`).

The nightly run sets it too (owner decision OD-024): `ci.yml` has a `schedule` trigger and the `DESIGN_SCREENS` expression is true for `github.event_name == 'schedule'`. Without the switch the script prints `design screenshots not requested`, takes none of the shots below (the `secure-*` blank ones are on the same switch, in both boots) and the `screens/` folder stays empty.

- Home, Settings, Your privacy and the lock screen are `FLAG_SECURE`, so `adb screencap` returns blank images for them. That is correct security behaviour. The old shots are kept, renamed `secure-home-*.png` (and `secure-home-en-XA.png`), and the log prints `FLAG_SECURE: capture is expected to be blank (<name>)`, so nobody mistakes them for a bug.
- The readable screens come from `e2e/mobile/design-screens.yaml`: a non-test Maestro flow (tag `design-evidence`, not run by `pnpm e2e:mobile`) that uses `takeScreenshot`. `run-maestro.sh` runs it at the end of the English boot, after all blocking flows, three times: `scale1-light`, `scale2-light` (`font_scale 2.0`) and `scale1-dark` (`cmd uimode night yes`). Font scale and night mode are set back to 1.0 and off afterwards, and again by the exit trap. Each run first seeds a fresh invite, a used invite and the `sister` identity.
- States per run, as files `<prefix>-<state>.png` in the `screens/` folder of the Maestro output artefact (already uploaded on every run): `si1-idle`, `si10-empty`, `si10-invalid-link`, `si4-invite-only` (stand-in identity `stranger`), `si3-problem` (used link), `si2-preview`, `cn1`, `cn2-unticked`, `cn2-ticked`, `cn2-after-system-back`, `cn3-top`, `cn3-end`, `cn4-idle`. The flow stops at CN-4 and joins nobody. Only synthetic data is on screen (Olive, Test family).
- A failure in the flow, or in its seeding, prints a `::warning` and never fails the job; screenshots taken before the failure are kept. The run starts in the `screens/` folder because Maestro writes a relative `takeScreenshot` path to the current folder (UNVERIFIED for Maestro 2.14.0); files that land in the repository root instead are moved there afterwards.
- This seeding wipes the database, so the pseudo boot re-seeds `sister` as a joined member (it already does).
- States in the design review's list that this flow does not reach: "Signing in...", "You need internet", the sign-in failure banner, the invite loading and "could not check" states, CN-4 signing in and the join-failure banner, the policy screen, and everything behind `FLAG_SECURE`. They need a deliberately broken backend or a scripted state and are for a follow-up.

#### STORY-096 crash flow and the logcat proof (S5-0b, M-86-1)
`run-maestro.sh` runs `STORY-096-error-boundary` on every run, right after the two STORY-100 flows (the flow is tagged `nightly`, but the harness names it, so the tag does not gate it), after `seed-owner-family` and with logcat cleared. The flow needs the E2E build's `fhr-e2e://crash` link. Then `logcat_proof` dumps logcat (`-v threadtime`) and fails the job if a line written by the app's own process (`pidof dev.fhr.app`, plus every `Start proc <pid>:dev.fhr.app` the system logged, in case the app restarted) holds `PRAGMA key` (any case), a run of 64 or more hex characters (L-B3-1), `Hemoglobin`, `Cholesterol`, `g/dL`, `13.2` next to `g` or after Hemoglobin, or `182` after Cholesterol. Lines of other processes are ignored on purpose: the system logs the deep link itself (`ActivityTaskManager START ... dat=fhr-e2e://crash?message=Hemoglobin...`), which is not a leak. A bare `13.2` or `182` is not searched for alone (build numbers and sizes). Output is the process ids, the line count and, for a leak, line number and tag only. No process id is a failure, never a pass. Self-test: `scripts/ci/test-logcat-proof.sh` (runs in `lint-types`).

#### S5-B3 emergency card flows and device checks (STORY-051, STORY-080)
Added 21 Dec 2026. After the STORY-096 logcat proof, `s5b3_checks` in `run-maestro.sh` runs, on every run, when `apps/mobile/src/emergency` and the STORY-051 flows are in the tree (otherwise a `::notice` and nothing): `STORY-051-emergency-card-offline` (seed `seed-emergency-offline`; `MANAGED_ID`, `OTHER_ID` and `OTHER_NAME` come from the seed's output, `OTHER_NAME` being the synthetic owner name), then `STORY-051-device-checks.sh` `encrypted`, `prefs`, `backup`, `permissions` (the store the offline flow left on the phone), `bmgr backupnow` (informational), `STORY-051-emergency-card-single` (`seed-emergency-alone`), `STORY-051-emergency-card-two-taps` in Standard and Calm (`seed-emergency-standard` and `-calm`, `PERSON_ID` from the seed, `WHO=brother`), and `STORY-080-signout-wipe.sh` (`seed-emergency-two-accounts`, which prints `WHO_A`, `NAME_A`, `WHO_B`). The seeds are in `e2e/support/seed-s5b.ts` (invented names, phone numbers and entries only). Every check runs (including `STORY-051-db-selfcheck`, `damaged` + `STORY-051-damaged-store`, `keyed` and `STORY-051-locked-deeplink`) and the job fails at the end if any failed (names listed in the `::error`).
- The device scripts use `adb shell run-as dev.fhr.app`, which needs a debuggable app; the E2E build is a release build. `install_runas_shim` puts an `adb` shim first in PATH that runs the same command as root (`su 0`, present on the google_apis image) inside `/data/data/dev.fhr.app`, and falls back to the real `run-as`. The scripts are unchanged. UNVERIFIED until a run shows `su answers: uid=0`.
- `keyed` no longer needs a key (header check and plain `sqlite3` refusing the file; `sqlite3` must be on the runner). `damaged` is followed by `e2e/mobile/STORY-051-damaged-store.yaml` (new, ours): a damaged store reads as none, so the list shows `ec-not-saved`, not `ec-damaged` (that is for one damaged entry). After `STORY-051-db-selfcheck` the harness prints the app process's `db_selfcheck_*` log codes (codes only, 64-hex runs masked). `STORY-080-signout-wipe.sh` runs its `maestro test` calls through a `maestro` shim that adds JUnit output and `--debug-output` and, on a failure, runs the same `dump_diagnostics` as `run_flow`. `STORY-051-db-selfcheck` runs with the owner-alone seed (it needs a single card). `STORY-051-locked-deeplink` runs with `ROUTE=fhr://emergency` and device PIN 1234 (set and cleared by the harness): the flow turns the app lock on in Settings and waits 8 s, and the E2E build locks after 5 s (`E2E_BACKGROUND_LOCK_MS`).

#### S5-A7 add a report on Android (STORY-001, 006, 007)
Added 21 Dec 2026. `s5a7_checks` (`scripts/ci/s5a7-checks.sh`, sourced by `run-maestro.sh`, run after the STORY-100 flows) runs when `apps/mobile/src/upload` exists (otherwise a `::notice`): seed `seed-upload-roles` (`e2e/support/seed-s5a.ts`: the owner, and brother as a viewer; it prints `WHO`, `VIEWER`, `PERSON_ID`, `OWNER_PROFILE`), then the protected driver `e2e/mobile/STORY-001-upload.sh` (fixtures pushed, `perms`, the file, optimise, removal and three-photo flows, `rows`, `logs`, `inbox` after each, the viewer flow) with `PSQL`, `SIZES`, `REMOVED` and `KEPT`. `REMOVED` and `KEPT` come from the `expected.json` of `fixtures/page-removal/pr01-two-blank-pages-digital`; `SIZES` fixes the words and the shape of both sizes (`Made smaller: <n> KB|MB to <n> KB|MB.`) and leaves the numbers to the app, because the stored size is not known before the flow. The driver's `run-as` calls go through an `adb` shim that runs them as root through `su 0` (the E2E build is a release build), and its `maestro test` calls through a shim that adds JUnit output and `--debug-output` and prints the per-command diagnostics on a failure.
- Kill mid-job (R3): `STORY-001-upload-killed-midjob.yaml` (ours) picks a file and stops on the review screen; the harness checks `files/inbox` has the copy, runs `am force-stop`, relaunches, polls until `home-title` is on screen and runs `STORY-001-upload-device-checks.sh inbox` at that moment (it must be empty).
- Lock across the picker (R7.2): `STORY-001-lock-across-picker.yaml` (ours) turns the app lock on, opens the picker, waits 8 s (the E2E lock time is 5 s, `apps/mobile/src/lock-timeout.ts` from S5-B3; skipped with a notice while that file is absent), returns and expects `lock-screen` and no upload screen.
- Canary (R4): a fixture PDF is pushed to Downloads under a unique name (`cnry-<random>.pdf` (short: the picker shortens a long name in the middle)), `STORY-001-upload-canary.yaml` (ours) picks it by that name and saves; `a7_canary_check` then fails the job if the canary appears in a log line written by the app's own process (counts only; the rest of logcat is counted for information, since the system and the picker may log names).
- Instrumented tests (R2.4, L-A7-3): `apps/mobile/modules/fhr-intake/android/src/androidTest/` (`STORY001CopyIntakeTest`, a test `ContentProvider`) run last with `./gradlew :fhr-intake:connectedDebugAndroidTest` on the job's emulator: the cap and cap plus one byte, our own authorities, a `../x` display name, a PDF declared as image/jpeg, HEIC, a provider that throws, and the WebP to PNG step (pixels equal, the WebP gone, a UUID name, refusals leave no new file). The dependencies (androidx.test runner, core and rules 1.7.0, JUnit 4.13.2) are `androidTestImplementation` only; the versions are those of the project's own expo-modules-core 58.2.3 (maven.google.com was not reachable from the authoring machine on 21 Dec 2026). The PR job limit is now 60 min and the emulator step 40 (45 with design screenshots).
- The same shims are in the S5-B3 harness (`run-maestro.sh`); they should move to one file when both PRs have merged.

#### Text size changed while the app is open (STORY-001, STORY-073 AC3)
Added 1 Jan 2027, UNRUN when written. `s001_text_size` in `run-maestro.sh` (group `text_size`, part `upload`) fills the lab field of "Check before saving", then sets the font scale to 2.0, 1.0, 2.0 and 1.0 with `adb` while the app stays in front. The four `STORY-001-text-size-*` flows after that check that the typed words are kept and that Home's tabs stand in two rows at 2.0 and in one at 1.0 (that layout reads JavaScript's own font scale). In the 3 seconds after each change the events log must show no `wm_on_create_called` (the screen was made anew) and no `wm_on_resume_called` (JavaScript would then learn the size without our module). A change of the font scale no longer leads back to Home: a flow that goes on after one finds the screen it left.

#### Font-scale flows (STORY-068, 087, 090)
Added 20 Dec 2026. Five checks named `STORY-nnn-font-scale-*.yaml` in `e2e/mobile/` (Calm Settings as member and as owner, the leave page, Calm Home with the disclaimer footer, the owner's export screen). `run-maestro.sh` (`font_scale_shots`) runs them at the end of the English boot, with the design screenshots (same switch: `DESIGN_SCREENS=1`), after `seed-calm-family` (owner, sister and brother; owner and sister in Calm). Each is run at `settings put system font_scale 1.0` and again at `2.0`; the font scale is restored afterwards and by the exit trap. The step timeout is 25 min instead of 15 when `DESIGN_SCREENS` is 1.
- They are checks, not only evidence: each flow uses `scrollUntilVisible` (which needs the whole element inside the screen) and `assertVisible` on the key control. A failed flow fails the job, after the others have run. They carry the tag `font-scale` only, so `pnpm e2e:mobile` (`pr-smoke`) does not run them (they need `SHOT`).
- STORY-087 is skipped with a `::notice` while `apps/mobile/src/ExportScreen.tsx` is not in the tree (PR #49). Its ids come from #49's branch and are unverified until that merges.
- The owner has no "Leave the family" row in Calm Settings on main (`AppRoot.tsx` passes `onLeave` only to a non-owner); the owner flow asserts that it is absent.
- No screenshots: Settings, Home, the leave page and Your privacy (the export screen) are `FLAG_SECURE` and capture blank (owner decision 20 Dec 2026: it stays, no E2E build skips it). The assertions read the accessibility tree, so they are the check. They run with `DESIGN_SCREENS=1`: the `design-screenshots` label, a manual run, and the nightly.

#### S5-B5 DS-16, a share while the disclaimer step is due
Added 21 Dec 2026. `ds16_share_while_step_due` in `run-maestro.sh` (after the STORY-096 logcat proof): when the APK's manifest declares an `android.intent.action.SEND` handler (checked with `aapt2 dump xmltree`; without one it prints a `::notice` and skips, since the share intake of UP-10 is not in the app yet), it seeds `seed-disclaimer-unacknowledged`, pushes `fixtures/reports/fx01-lipid-single-column-digital/report.pdf` to Downloads, looks up its MediaStore content URI, and runs `STORY-090-disclaimer-share-wait.yaml` (sister signed in, the step on screen). Then `adb shell am start -a android.intent.action.SEND -t application/pdf --eu android.intent.extra.STREAM <uri> --grant-read-uri-permission -n dev.fhr.app/.MainActivity` (flags as in Android Developers, "Android Debug Bridge", https://developer.android.com/tools/adb, "Specification for intent arguments", read 21 Dec 2026), then `STORY-090-disclaimer-share-continue.yaml`: the step is still on screen and no `upload-*` screen is open; after "I understand" the upload screen (person choice or review) opens. The file list of `/sdcard` (`find`) is compared before the share, after it and after the upload opens: any new file fails the job (the shared file must not be copied to shared storage). UNVERIFIED on the emulator: that the shell may grant the MediaStore URI to the app. Both flows are new and ours.

#### S5-B4 "Whose reports?" (STORY-058)
Added 21 Dec 2026. After the STORY-096 logcat proof, `run-maestro.sh` runs, on every run while the flow is in the tree, `node e2e/support/seed-person-choice.ts seed-family-people` (the qa-lead's seed: `seed-owner-family` plus the managed adult "Xavier Xtra" added by brother) and then `e2e/mobile/STORY-058-whose-reports.yaml`, which signs in as brother through the identity link itself (no `set_identity`). The flow goes offline in the middle, so flight mode is switched off again afterwards whatever the result. The flow is tagged `nightly`, but the harness names it, so the tag does not gate it.

#### Maestro flow order and what each flow needs in the database
Every seed in `scripts/ci/maestro-seed.ts` wipes the synthetic data first, so the order in `run-maestro.sh` is fixed. Member "sister" (stand-in
identity `sister`) is made a member only through the real join flow (`prepare-invite`, Auth sign-in with the stand-in, `redeem-invite` with
consent), never by direct inserts. `seed_joined` = `maestro-seed.ts seed-joined`; `seed_invites` = `maestro-seed.ts seed`.

| Step | Seed before it | Sister must be | Why |
|---|---|---|---|
| 1. `STORY-095-api36-smoke` (English boot) | `seed_joined` | joined, with consent | the smoke flow signs in and expects Home; a non-member gets `invite_only` from the hook |
| 2. `STORY-091-consent` | `seed_invites` | not joined (she joins at the end of this flow) | the flow runs the decline steps, then Back, re-tick, agree, join. `assert-joined.sh sister@example.test` afterwards needs exactly 1 auth user, 1 account, 1 profile, 1 membership and 2 consent records (`privacy_notice` and `family_visibility`, each with its `CONSENT_VERSIONS` text version (imported from `packages/core`)) |
| 3. `STORY-067-accept-invite` | `seed_invites` | not joined (she joins in this flow; the seed wipes the account step 2 created) | fresh valid invite plus a used one; leaves her joined |
| 4. `STORY-085-google-signin` | none | joined (from step 3) | signs in as her, then as `stranger` and `cancel` |
| 5. `STORY-078-app-lock` (PIN 1234 set and cleared around it) | none | joined | needs a signed-in member |
| 6. `STORY-078-lock-after-5-min` | none | joined | nightly only (`RUN_NIGHTLY=1`) |
| 6a. `STORY-100-about-you` (slice 3) | `seed-slice3.ts seed-unconfirmed`, then `set_identity sister` | joined, FS-1 not done | always runs. Sets `FLOW_TIMEOUT=240` |
| 6b. `STORY-100-under-18` | `seed-unconfirmed` again (6a confirmed her), `set_identity sister` | joined, FS-1 not done | always runs; the account is deleted by the flow |
| 6c. `STORY-062-transfer-ownership`, `STORY-064-add-managed-profile`, `STORY-092-parental-consent` | `seed-owner-family` before each | owner (the stand-in's `owner`), sister, brother, a waiting child | `RUN_NIGHTLY=1` only. The flows sign in themselves (`subflows/sign-in-as.yaml`), so there is no `set_identity` |
| 6d. `STORY-071-activity-log` | `seed-activity` | as 6c, plus 60 activity entries | `RUN_NIGHTLY=1` only; signs in itself |
| 6e. `STORY-065-handover`, `STORY-065-handover-under-18` | `seed-handover` before each (prints `HANDOVER_LINK=<INVITE_ORIGIN>/join#t=<token>`, parsed by `seed_handover` like `INVITE_LINK`), then `set_identity sister` | sister has no account yet | `RUN_NIGHTLY=1` only; the flow gets `-e HANDOVER_LINK=...` |
| 7. `STORY-093-pseudo-locale` (second boot, quarantined) | `seed_joined`, after the reboot | joined, with consent | signs in as her; re-seeded because the English boot leaves the data in whatever state its last flow left; a seeding failure is reported as a harness failure of the quarantined step |

Slice 3 flows run in the English boot after `STORY-078` and before the design screenshots, each blocking. `e2e/support/seed-slice3.ts` seeds them:
the seeded owner is the stand-in's `owner` (email `owner@example.test`, confirmed, with an `auth.identities` row for the stand-in's `sub`), so no roles
are swapped and no trigger is bypassed. It assumes the slice 2 amendment (`docs/testing/s3-protected-amendments/amend.mjs`: every joined member confirms their
age), which lands with PR 3, so the slice 3 flows are green only once it is in.

**Job limit and the lock flow.** The 5-minute lock flow (`STORY-078-lock-after-5-min`) waited 4 min and then 5 min 5 s, so it needed about 10.5 min. Since 23 Dec 2026 it waits 8 s, because the E2E build locks after 5 s; the 5-minute rule is proved by the core lock-timer unit test. The times below are from before that change.
Run 50599074402 (PR #13, `full-android`) killed it at its old 420 s limit (exit 124) and the slice 3 flows after it never ran. It now runs **last**,
with `FLOW_TIMEOUT=720`, after its own seed and PIN, so it cannot starve the slice 3 flows. Labelled-PR worst case, estimated from that run (job start to
emulator ready 9.6 min, the slice 2 flows 4.5 min, slice 3 always-on flows 2.5 min, six nightly slice 3 flows about 18 min, lock flow 10.5 min, the pseudo boot and
teardown about 5 min): **about 50 min, over both 30 and the old 45**. A labelled PR is a `pull_request` event, so `ci.yml` now gives the android job 75 min
when the label `full-android` is set (and on every non-PR run); an unlabelled PR keeps 30. Check the real total after the first green labelled run.

**When to use the nightly tier on a PR.** `RUN_NIGHTLY=1` (the 5-minute lock flow and the six slice 3 flows above) is set by the nightly run, by the PR
label **`full-android`** (adding it starts a run; the job timeout is then 45 min, not 30) and by a manual run on `main`, or on a branch with the box `nightly_flows` ticked. Use it
at least once on the slice 3 PR before it merges, and on any PR that changes the Family, Activity or About-you screens; it adds about 20 min.

The "declined leaves nothing" half of STORY-091 AC3 (Not now, No do not join: no auth user, account, profile, membership, claim or consent row) cannot be
checked separately in the Android run: Maestro cannot query a database, and the flow keeps going to the positive path, so no pause point exists
where the harness could count rows. That proof stays with the web spec and `STORY-091.no-rows-before-consent.int.test.ts`. A clean split would
need a flow that stops after the decline (a qa-lead decision; the flow is protected).

Order in each of those jobs: `supabase start`, `scripts/ci/export-stack-env.sh` (writes `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_DB_URL` to `GITHUB_ENV`), the stand-in, `backend/supabase/scripts/ci-only/trust-standin.sh`,
`scripts/ci/wait-for-auth.sh` (polls `/auth/v1/health` until Auth answers after the shim restarted it), then
`scripts/ci/serve-functions.sh`.

- **Stand-in:** `STANDIN_ISSUER=https://accounts.google.com STANDIN_HOST=0.0.0.0 node e2e/support/standin-oidc.ts`, port 54990
  (the default). It binds `0.0.0.0` because the shim's container reaches it through the Docker gateway and the emulator through
  `10.0.2.2`. The runner is a throwaway VM with no other service on it. `STANDIN_URL=http://127.0.0.1:54990` is for the host-side tests.
- **Shim:** owned by backend-engineer (`backend/supabase/scripts/ci-only/`). It refuses to run unless `CI=true` and
  `GITHUB_ACTIONS=true` (exit 78). Its CA is valid for `accounts.google.com` only, lives in `mktemp -d "$RUNNER_TEMP/standin-pki.XXXXXX"`,
  and its private key is deleted straight after signing the leaf.
- **JWKS override:** `FHR_TEST_OIDC_JWKS_URL=http://<Docker network gateway>:54990/jwks.json`, computed after the shim runs and written
  to the Edge Functions env file only. The function refuses any host that is not loopback, private or `host.docker.internal`.
  The issuer is never overridden.
- **Env values:** `GOOGLE_WEB_CLIENT_ID=fhr-standin-client` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=ci-dummy-not-a-secret` are set at
  the top of `ci.yml` (workflow level, because `config.toml` reads both with `env()` in every job that runs `supabase start`, `db`
  included). `WEB_ORIGIN=http://127.0.0.1:4173` is set there too: the origin `create-invite` puts in invite links, which
  `scripts/ci/serve-functions.sh` writes to the functions env file (it fails if unset) and the `.int` tests read. It is the origin the e2e
  web app is served on (`apps/web/playwright.config.ts`, port 4173). They are dummy values for a local stack that disappears with the runner; they are not GitHub secrets and the owner adds nothing.
- **Rate-limit key:** `serve-functions.sh` writes a random `RATE_LIMIT_HMAC_KEY` (`openssl rand -hex 32`, 64 characters, masked, never printed) to the Edge Functions env file, so `functions`, `web-e2e` and `android` all get one (the functions answer 503 without it).
- **Logs:** `functions serve` writes to `$RUNNER_TEMP/functions-serve.log`, named by `FUNCTIONS_LOG_FILE`, for the STORY-067 AC13 test.
  The "Serve log on failure" step prints the last 60 lines of it (synthetic data only).

### Rules from the guard test, and how they hold
- Every job that touches the stand-in or the shim (`functions`, `web-e2e`, `android`) has no `environment:`, no `secrets.` and
  `permissions: {contents: read}`. The test reads the parsed job, so do not add a `security-events` or other write permission to them.
- No `upload-artifact` step uploads the PKI, a key, a certificate or a CA. The two uploads that exist are the Playwright report
  and the Maestro output; neither path is near `$RUNNER_TEMP/standin-pki.*`.
- The PKI is under `$RUNNER_TEMP` (done by the shim). `deploy-backend.yml` and the bootstrap script never mention `ci-only/`.
- `config.toml` is never pushed from CI (`supabase config push` appears in no workflow).

### Release artefact check (security review M5)
`node scripts/ci/check-release-artefacts.mjs [--web dir] [--dir dir] [--apk file] [--expect-found]` fails if a build holds any of
`__FHR_E2E_GOOGLE__`, `/__identity`, `10.0.2.2:54990`, `fhr-e2e` (the debug scheme, which also catches `fhr-e2e://identity`),
`VITE_E2E_STANDIN` or `EXPO_PUBLIC_E2E_STANDIN`. It searches raw bytes as UTF-8 and UTF-16LE, so the Hermes bundle and the binary
`AndroidManifest.xml` inside an APK are covered without a decoder. It prints file names and marker names, never content. The scan is
`scripts/ci/check-no-standin-in-artefacts.ts <folder>...` (the path and exit codes 0, 1, 2 are fixed by the guard test); the `.mjs`
wrapper adds APK unpacking (`unzip`) and the positive control.

| Where | What is checked |
|---|---|
| `security` job, every PR and `main` | production `apps/web/dist` (no E2E flag), the `expo export --platform android` bundle, and `expo config --type public --json` (the scheme the config declares). This is the release JS bundle, built the way a release is built. It does not see the manifest: config plugins add to it, so `check:apk` reads the schemes and components of the built APK (`android` job and `release.yml`) |
| `web-e2e`, `android` | positive control with `--expect-found`: the E2E web build and the E2E APK must contain a switch. It proves the scan works on those artefacts and that the flag took effect. If the flag is renamed, this fails and the markers are updated together |
| `release.yml` and `deploy-web.yml` | run `check-release-artefacts.mjs --apk <release APK>` and `--web <dist>` respectively on the real artefacts before drafting the release or deploying |

**Google client (STORY-112 AC4).** `release.yml` adds `--google-client-id-env EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: the check fails unless the app's code
(`assets/index.android.bundle`) holds that client ID as bytes, and fails if any file holds the CI stand-in client. The ID is never printed. Not yet
seen on a real release APK: if Hermes stored the string in another form, the step would fail, not pass.

The Gradle APK in the `android` job is an E2E build, so it cannot be the release APK. A second Gradle build only to check a manifest
would add 10 to 15 minutes, which is why the PR check uses the Metro bundle and the resolved config instead.

### Android job time: proposal (not implemented, for the team lead)
Note, 20 Dec 2026: the affected-only `changes` job ("Affected-only jobs" above) is implemented and is a different mechanism from option 1 below; the warm `android` time is now measured (17.5 min), so this proposal's trigger (over 20 minutes) has not been met.
Slice 2 adds to the `android` job: `supabase start` with the images pulled, the stand-in, the shim (one extra image, `node:22-alpine`),
`functions serve`, four more Maestro flows in the English boot (STORY-091, 067, 085, 078, plus the seeding and the sign-in the smoke flow now does) and the second, quarantined pseudo-locale boot (issue #3) that reuses the same backend and stand-in, and the English-boot step limit goes from 10 to 15
minutes (the pseudo boot step keeps its 6). The job already measured 15.7 to 20.8 min cold before this. My estimate is +3 to +6 min (UNMEASURED: no runner was available
to me; the first PR run gives the real number in the job's Timings table). If the cold run goes over 20 minutes, options in order of
preference:
1. **Slice 2 flows only when mobile is affected, otherwise nightly.** The step keeps the name `android` and always runs the slice 1
   smoke; the slice 2 flows and the backend start run only when `apps/mobile`, `packages/*`, `e2e/mobile`, `backend/supabase` or the
   lockfile changed in the PR (a `git diff --name-only origin/main...` check in the first step, written to `GITHUB_ENV`), and always in
   a new `nightly.yml` (cron) together with `STORY-078-lock-after-5-min` (`RUN_NIGHTLY=1`). The check stays one required status with a stable
   name; the cost is that a backend-only PR is not exercised against the app by Maestro until the nightly run.
2. **Start the backend while Gradle builds.** `supabase start`, the stand-in and the shim are independent of the Gradle build except for the
   publishable key baked into the APK. The key of a local CLI stack is fixed per CLI version in practice (UNVERIFIED), so the build could
   start in parallel with the backend. Saves 2 to 3 min, adds YAML complexity.
3. ADR-008's fallbacks (shard Maestro, run the emulator on `main` only) as already listed under "Budget risk".

### Open points for other agents (found while wiring)
- **Cleartext HTTP on Android:** the E2E APK talks to `http://10.0.2.2:54321` and `http://10.0.2.2:54990`. A release build with
  target SDK 36 refuses cleartext traffic unless the E2E build allows it (for example `usesCleartextTraffic` through
  `expo-build-properties`, only when `EXPO_PUBLIC_E2E_STANDIN=1`). That is app config, not CI; the release check above fails if a
  release carries `10.0.2.2:54990`, but it cannot see a cleartext flag.
- **Invite link origin in Maestro:** `INVITE_ORIGIN` is `http://10.0.2.2:4173` in `ci.yml`, a guess (UNVERIFIED) at an origin the mobile
  invite parser accepts. The android engineer must confirm the allowed origin for the E2E build.
- **`psql` on the runner:** `scripts/ci/maestro-seed.ts` uses the `psql` that GitHub's ubuntu image ships, as `e2e/support/seed.ts`
  already assumes for `web-e2e`. If it is missing, add the apt install used in the `db` job.
- **Deploy workflows:** `deploy-backend.yml` runs `check-no-standin-in-artefacts.ts backend/supabase/functions --skip-dir=tests` before it links the project, so a deploy fails if function code carries a test switch. The guard test ignores that literal name (qa-lead, 477717f). A future web deploy or release workflow must do the same on its artefacts.

## CLI telemetry (Supabase CLI 3.8.0)

The CLI bundles `posthog-node`. `DO_NOT_TRACK=1` and `SUPABASE_TELEMETRY_DISABLED=1` are set in `ci.yml` (top level) and `deploy-backend.yml`. A blocked
connection to `eu.i.posthog.com` was seen in the agent sandbox while `supabase functions serve` ran with both set, so either another CLI call ran
without them or a code path ignores them.

**Proof in the `functions` job** (`scripts/ci/telemetry-trap.sh`, `telemetry-trap.mjs`, test `telemetry-trap.test.mjs`): before `supabase start` the job maps
five PostHog hostnames (`eu.i`, `us.i`, `eu`, `us`, `app`) to 127.0.0.1 and ::1 in `/etc/hosts` and listens on port 443 there. The last step fails the job
if anything connected (it prints a count, never the bytes). This holds whatever the CLI does internally, for every CLI call in the job (`start`, `status`,
`functions serve`). It does not cover other hostnames or a hard-coded IP: a clean result means "no connection to these hosts", nothing more.

**`SUPABASE_TELEMETRY_DEBUG=1` is not used.** I could not read what it prints: the CLI binary and source are not reachable from this sandbox (GitHub access to
`supabase/cli` is not enabled here), and I did not guess its output format or whether debug mode still sends. If the owner wants it, run one
`SUPABASE_TELEMETRY_DEBUG=1 supabase status --workdir backend` on a runner, read what it prints, and only then make a check from that text.

## How to re-run
- One failed job: on the run page, "Re-run failed jobs" (or `gh run rerun <run-id> --failed`). A flaky pass must be
  reported as flaky and quarantined within a working day (TEST_STRATEGY section 14).
- Whole run: "Re-run all jobs". Cold caches: bump the cache key suffix (AVD) or delete the cache under Actions, Caches.
- Locally, the commands match the steps: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`,
  `pnpm test:golden`, `pnpm db:test`, `pnpm e2e:web`. The scripts in `scripts/ci/` run with plain `node` from the repo root.

## Dependabot
Weekly (Monday 06:00 Asia/Kolkata): npm minor and patch grouped into one PR, majors grouped into another, the fixture
generator and GitHub Actions each grouped. Dependabot PRs run the same checks; merge only when green. An action
update must keep a full SHA and a version comment.

Ignored in the root npm entry (each with its reason in a comment in `.github/dependabot.yml`; PRs #5 and #6 were closed for these):
`react`, `react-dom` and `react-native` minor and patch (Expo SDK 58 pins them, and the web app pins the same React, ADR-001);
`typescript` major (typescript-eslint 8.76.0 does not accept 7, ADR-001); `expo*` major (moves with the Expo SDK).
The `expo*` wildcard in `dependency-name` is from memory of Dependabot's option reference, which was not reachable when this was written:
confirm on the first Monday run that no `expo-*` major PR appears.

## Not here yet
**Third-party licence notices (security, slice 3 review I15): built** in #104. `ops/gen-licences.ts` writes `licences.generated.ts` for each app, and
Settings, "About and disclaimer" shows it. `check-licenses.mjs` checks only the allowed licences.
`release.yml` and `deploy-web.yml` now exist ("Release and web deploy" below). A CI-only-key APK from `main` (`main.yml`, STORY-089 AC2) is not built. The hosted-pooler run of
`backup.yml` waits for the owner's secrets ("End-to-end proof" below).

## Deploy: `deploy-backend.yml` (STORY-097)

Puts the database migrations and the Edge Functions on the hosted Supabase project. Owner setup:
docs/OWNER_SETUP.md, sections 0 and 3.

**Triggers.** A `push` to `main` that changes `backend/supabase/**` or the workflow file, and `workflow_dispatch`.
The job has `if: github.ref == 'refs/heads/main' && vars.SUPABASE_PROJECT_REF != ''`, so a manual run from any
other branch is skipped and never reaches production. It is also skipped until the owner sets the variable.

**Approval.** The job runs in environment `production`. The owner is the required reviewer, deployment branches are
limited to `main`, and administrator bypass is off. The owner checks that the run's branch reads `main` before
approving.

**Secrets and variables (exact names).**
- Secrets in environment `production`: `SUPABASE_ACCESS_TOKEN` (scoped token), `SUPABASE_DB_PASSWORD`.
- Repository variables: `SUPABASE_PROJECT_REF` (bare ref or project URL; both work), `SUPABASE_PUBLISHABLE_KEY`.
- `SUPABASE_DB_PASSWORD` is passed only to `db push`. CLI 3.7.0 `link` ignores the database password (it warns if
  one is given), so the Link step does not get it.
- `DO_NOT_TRACK=1` and `SUPABASE_TELEMETRY_DISABLED=1` (job-level here, top-level `env:` in `ci.yml`; `restore-test.yml` and the other scheduled workflows never run the CLI) switch the CLI's usage reporting off. Both names
  are read in the CLI 3.7.0 source (`shared/config/cli-settings.layer.ts`).

**Steps, in order.** Checkout, Node (from `.nvmrc`), Supabase CLI 3.8.0, read the project ref, `supabase link`,
`supabase db push --remote`, `supabase functions deploy --use-api` (no Docker needed), smoke check.

**What the log shows.** The log is public, and a migration that fails on a stored value makes the CLI print that value, in the message or in its DETAIL (tried with CLI 3.8.0 and a made-up row, 1 Jan 2027). So both outputs of `db push` go through
`node ops/migration-log.ts`: file names, the SQLSTATE code and the statement number, and "N other line(s) not shown". For the full message run the same migration on a local stack (`supabase start --workdir backend`, then the same rows as the failing one), or ask the owner to
read Supabase's own Postgres log. After an update of the CLI a good run may hide new lines: add their exact shape to `KNOWN`. Test: `ops/test/STORY-097.migration-log.test.ts`.

**Concurrency.** Group `deploy-backend`, `cancel-in-progress: false`. A running deploy is never cancelled, because
stopping `db push` half way could leave the database changed with no functions to match. A newer waiting run
replaces an older waiting one, so the owner only approves the latest. Not verified yet: whether a run that is waiting
for the owner's approval counts as waiting or as running here. If it counts as running, newer runs queue behind it
instead, which is safe but slower: approve or reject the older run first.

**Smoke check** (`node ops/deploy-smoke.ts`). It calls `ping()` and checks that every ops function answers 401
without its secret (deployed and gated). Slice 3 adds `purge-activity-log`, `change-role`, `transfer-ownership`,
`create-invite`, `list-invites`, `save-about-you`, `get-about-you` and `purge-rate-limit-hits`, `create-profile`, `approve-child-profile` and `decline-child-profile` (`SLICE3_FUNCTIONS`, passed as a second argument so the protected STORY-097 test that pins
the original seven still holds): the job function answers 401 without `x-job-secret`, the others 401 without a session token.
`supabase functions deploy` has no `--only` list, so it deploys every function in `config.toml`. It prints `ok`, or `error:<code>` with `<code>` one of `config`, `ping`,
`functions`, `auth_settings`, `network`. It sends no secret and prints no response body.
`auth_settings`: Supabase Auth did not say that "Confirm email" is on (`mailer_autoconfirm: false` in `/auth/v1/settings`; STORY-086 AC9), or it said that passkeys are on. The deploy itself is done by then: put it right in
Supabase (Authentication, the Email settings; `docs/OWNER_RELEASE_SETUP.md` section 4), then re-run the workflow. `checkAuthSettings` is separate from `runDeploySmoke`, whose calls a protected test counts.

**Timeout.** `timeout-minutes: 15` can still cut a step off. After a timeout, read the run log to see which step
stopped, then re-run the workflow. What a re-run does after a partial `db push` has not been tested yet.

**Residual risks.**
- The environment holds the database password, which gives full access to the database. The token's scope does not
  limit that.
- The owner is the only reviewer. There is no second pair of eyes, so the branch check before approving matters.

## Scheduled operations (ADR-005)

These run from `main` in environment `ops` and use the secrets listed below; `ci.yml` (above) uses none.
**Variables are repository variables** (Settings, Secrets and variables, Actions, Variables), not environment
variables: each job's `if:` reads them before the environment is attached, so a variable entered only in `ops`
leaves the job skipped silently.
Design: ADR-005 (keep-alive, backups, restore tests, usage), ADR-encryption-readiness Part B.

### Scheduled workflows (all in GitHub environment `ops`)

**Order (STORY-088, security review L-62-1).** `purge.yml` (04:27 UTC, which runs `process-deletions`) must stay later than `backup.yml` (02:05 UTC) by more than the backup takes: a deletion writes its tombstone and purges the account after that night's dump, so no dump taken after a tombstone exists still holds the account. Keep it so when either cron changes. The tombstone lives 30 days (a lifecycle rule scoped to `tombstones/`, UNVERIFIED, OWNER_SETUP); if the rule cannot be scoped, the bucket-wide rule deletes it about 6 days later, which still outlives the 7-day dumps except by hours, so ask the team lead first.

| Workflow | Cron (UTC) | What it does | Heartbeat | Story |
| --- | --- | --- | --- | --- |
| `keep-alive.yml` | `17 3 * * *` | `node ops/keepalive.ts`: POST `rpc/ping` with the publishable key, then the keep-alive heartbeat | `keep-alive` | STORY-097 |
| `backup.yml` | `5 2 * * *` | `bash ops/backup.sh`: `pg_dump` (custom format, session pooler) piped into `age` (public recipients only), upload to B2 `db-backups` as `db-YYYY-MM-DD.dump.age` | `backup` | STORY-098 AC1-4 |
| `restore-test.yml` | `41 4 1 * *` | `ops/restore-test.sh` (fresh dump, throwaway key, restore into a service-container Postgres, PASS/FAIL), `ops/check-stored-dump.ts` (newest stored dump is under 48 h old and not implausibly small, from the listing only; see "Stored dump check"), `ops/retention-check.ts` (nothing older than 7 days, hidden versions included) | `restore-test` | STORY-098 AC5-7 |
| `usage.yml` | `11 4 * * *` | `ops/usage.ts` (R2 + B2 buckets with hidden versions + database size from `ops-usage`; one issue at 70%) (only when `R2_ACCOUNT_ID` is set, else a warning); `ops/bucket-private.ts` (always: unsigned GET on the two B2 buckets, on R2 too when its usage settings are set, else a warning; red if a bucket cannot be listed or R2 is half set); `ops/hidden-versions.ts` (always; see "Hidden versions check") | `usage` | STORY-099 |
| `purge.yml` | `27 4 * * *` | `ops/purge.ts`: the four purge Edge Functions, in order (stubs until slice 4), then `ops/purge.ts activity-log` (`purge-activity-log`, STORY-070 AC10) as its own step that runs even if the first failed, then `ops/purge.ts rate-limit` (`purge-rate-limit-hits`, security L9, behind `public.purge_rate_limit_hits(p_now)`) the same way; the heartbeat needs both to succeed | `purge` | STORY-082 |

`settings-check.yml` is not scheduled: the owner or the team lead starts it by hand on `main`. It says for each GitHub variable and
secret whether it is set, in the right place and in the right form, and whether the two environments are locked
(`scripts/ci/settings-check.mjs`). Each expression in it gives a word, never a value, because the logs are public. Its `production`
job waits for the owner's approval. A workflow that reads a new setting needs it in the script's lists (`settings-check.test.mjs` fails otherwise).

Rules every one of them follows (checked by `ops/test/*workflow*.test.ts`): triggers are `schedule` and
`workflow_dispatch` only; top-level `permissions: {}` and least privilege per job; `environment: ops`; a
job-level `if: vars.SUPABASE_URL != ''` (plus the bucket variables a job needs), so until the owner sets those
variables the job is skipped and the `ops` environment is not touched; every action pinned to a full commit SHA
with the release in a comment; no artifact upload; no secret echoed; no shell tracing; the last step is the
heartbeat and runs only if every earlier step succeeded. Actions logs of a public repository are public, so the
scripts print status words only (`ok`, `PASS`, `FAIL`, `error:<code>`).

Pinned today (19 Dec 2026, GitHub releases API, annotated tags dereferenced): `actions/checkout` v7.0.1
`3d3c42e5aac5ba805825da76410c181273ba90b1`, `actions/setup-node` v7.2.0
`8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`. Scripts import only `node:` built-ins, so the jobs need no
`pnpm install`; Node comes from `.nvmrc` (26).

#### Tools installed in the backup and restore jobs
- **age v1.4.0**, the linux-amd64 release archive, checked against SHA-256
  `63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd`. Source of the checksum: the `digest`
  field GitHub publishes for that release asset (`gh api repos/FiloSottile/age/releases/tags/v1.4.0`, read
  19 Dec 2026). The project also publishes `.proof` files (B1); verifying those is not done in CI. No `curl | sh`.
- **PostgreSQL client**, major version from the single env var `PG_MAJOR` (default 17) at the top of
  `backup.yml` and `restore-test.yml`, from the PGDG apt repository
  (https://wiki.postgresql.org/wiki/Apt, read 19 Dec 2026). The job fails unless the downloaded repository key has
  the expected fingerprint. **Open:** the fingerprint `B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8` is the PostgreSQL
  apt signing key as I recall it; the wiki page names only the short id `ACCC4CF8`. Confirm it on the first run
  (a mismatch stops the job, it does not weaken anything). **`PG_MAJOR` must equal the Supabase project's major
  version** (Project Settings, Infrastructure); the restore job's `postgres:17` service image must be changed
  with it.

### Variables and secrets (exact names)
Names follow docs/OWNER_SETUP.md. The owner adds them; agents never do.

Repository variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `B2_S3_ENDPOINT`, `B2_REGION`,
`B2_DOCS_BUCKET`, `B2_BACKUP_BUCKET`, `BACKUP_AGE_RECIPIENTS` (age **public** key), `R2_ACCOUNT_ID`, `R2_BUCKET`.
Optional: `R2_PUBLIC_BASE_URL` (the r2.dev or custom-domain URL, if the owner ever enables one, so the privacy
check probes it too).

Secrets in environment `ops` (branch `main` only): `JOB_SECRET`, `SUPABASE_DB_POOLER_URL`,
`B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`, `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`,
`R2_USAGE_ACCESS_KEY_ID`, `R2_USAGE_SECRET_ACCESS_KEY`.

| Workflow | Secrets it can see |
| --- | --- |
| keep-alive, purge | `JOB_SECRET` |
| backup | `SUPABASE_DB_POOLER_URL`, `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`, `JOB_SECRET` |
| restore-test | `SUPABASE_DB_POOLER_URL`, `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`, `JOB_SECRET` |
| usage | the four usage keys, `JOB_SECRET`, `github.token` (`issues: write`) |

Never present: a key that can decrypt a stored dump (OD-001), a document key, a service-role key.

Cloudflare Worker (separate): `WATCHDOG_SECRET`, `GITHUB_WATCHDOG_TOKEN`, variables `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `GITHUB_REPO`. See `ops/watchdog/README.md`.

#### S3 endpoints
- B2: `B2_S3_ENDPOINT` from the owner (`https://s3.<region>.backblazeb2.com`); the region is taken from it unless
  `B2_REGION` is set.
- R2: `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto` (Cloudflare R2 docs, S3 API compatibility,
  https://developers.cloudflare.com/r2/api/s3/api/; **not re-read in this session, re-check before the first
  run**).
- B2 hidden versions count toward storage, so `usage.ts` lists with `list-object-versions`. R2 has no versioning
  and is listed with `list-objects-v2`.
- The AWS CLI is told `AWS_REQUEST_CHECKSUM_CALCULATION=when_required` and `AWS_RESPONSE_CHECKSUM_VALIDATION=when_required`
  because recent CLI releases add CRC checksums that some S3-compatible stores reject. **Unverified against B2
  today**; if the first real upload is refused, look here first.

### Hidden versions check (security OV1, 23 Dec 2026)
The purge, account deletion and `expire-uploads` delete by name. Backblaze then only hides the file; the bucket's "Keep only the
last version" rule (docs/OWNER_SETUP.md) removes it about a day later. `ops/hidden-versions.ts` lists every version of
`documents-overflow` with the list-only usage key and fails the `usage` job with `warning:hidden_versions` when a version has been
hidden for more than 3 days, counted from the delete marker (or the newer upload). If that time is unknown (no marker, or no time on it) the upload time stands in, so the doubt warns. It prints one fixed word
(`ok`, `warning:hidden_versions`, `error:config`, `error:measurement_failed`): no name, id or count. No new key and no cost.
It runs even while the R2 part of the job is off, and after a failed step. The `usage` heartbeat is still sent only when
`R2_ACCOUNT_ID` is set and every step passed, so with R2 off a red run is noticed through GitHub's failed-run notification only.
When it is red: set the lifecycle rule, delete the hidden versions by hand in the console, run `usage` again.
**Not verified on a live bucket:** that `listFiles` alone may call S3 `ListObjectVersions` (if not, the job shows
`error:measurement_failed`; add `listBuckets` to the key or tell the team lead). Checked against local MinIO with versioning on:
the real AWS CLI output is read, and the hidden version counts as stale 4 days later.

### How a missed run is noticed (ADR-005 item 3, OD-002)
GitHub disables scheduled workflows in a public repository after 60 days without repository activity
(https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows). Detection does
not depend on GitHub:

1. Every job ends with a heartbeat to the Edge Function `ops-heartbeat`; the row holds only job name and time.
2. A Cloudflare Worker (`ops/watchdog/`, daily 05:30 UTC, no new service, free plan) pings Supabase (a second
   keep-alive) and asks `ops-status` which jobs are late (36 h; 35 days for the restore test). For each late job it
   opens one GitHub issue `Late job: <job>` (the owner gets GitHub's normal email) and, if GitHub disabled that
   workflow for inactivity, calls the enable endpoint.
3. A failed run is itself visible: the job fails before the heartbeat, GitHub emails the owner, and the watchdog
   raises the issue a day later.

No new ADR was needed: ADR-005 already records this design. No new paid service or account is involved; the one
owner action is deploying the Worker (README in `ops/watchdog/`).

### Ops scripts
`ops/*.ts` run with `node ops/<file>.ts` (type stripping, `node:` built-ins only). Tests: `pnpm --filter @fhr/ops
test` (plain) and `pnpm --filter @fhr/ops test:int` (needs `supabase start` and `supabase functions serve`, env
`JOB_SECRET`, `WATCHDOG_SECRET`, `SUPABASE_PUBLISHABLE_KEY`).

`ops/backup.sh` deviates from the literal contract wording in one way, on purpose: the encrypted stream is
checked for the age header and then written to the temp folder **as ciphertext**; the upload runs only after
`pg_dump` and `age` both exited 0. Streaming straight into `aws` would upload a valid-looking empty encrypted file
when `pg_dump` fails, replacing that day's good dump. Plaintext still never touches the disk.

`ops/restore-test.sh` ignores `pg_restore`'s exit status: restoring a Supabase dump into a plain Postgres always
reports ignorable errors (extensions and event triggers that Supabase owns). The proof is the two checks after it:
schema `public` of the restored database has the same tables, with the same row count each, as the source (an empty
table is fine, no table at all is not), so have `auth.users` and `auth.identities` (the sign-ins), and the newest applied migration in `supabase_migrations.schema_migrations`
equals the newest file in `backend/supabase/migrations`. It prints `PASS`, or `FAIL` and then `table: <name>` for each
table that differs: names only, never a count or a value.

**The source changes while the job runs (23 Dec 2026).** One `psql` session opens a `REPEATABLE READ, READ ONLY`
transaction, counts the rows, exports its snapshot (`pg_export_snapshot()`) and stays open while `pg_dump --snapshot=`
reads that snapshot, so the counts and the dump see the same rows and writes during the job cannot cause a `FAIL`.
It sets `row_security = off`, so a role that could see only some rows fails instead of counting them. Tried against a
throwaway Supabase Postgres with a writer running; **through the hosted session pooler it has not run yet.**

### Stored dump check (23 Dec 2026)
The job's Backblaze key can list and not read (it also covers the documents bucket). So `ops/check-stored-dump.ts`
judges the newest `db-YYYY-MM-DD.dump.age` by what a listing gives: the name, a date under 48 h old, and a size of at
least 20,000 bytes (`MIN_DUMP_BYTES`; the encrypted dump of the migrated schema with no family rows and the Auth schema was 446,783 bytes
on 23 Dec 2026). That only `age` output is ever uploaded is checked in `backup.sh` before the upload. Whether the
stored bytes open is proven only by the owner's quarterly restore by hand (docs/ops/RESTORE.md).

### End-to-end proof against real tools
The unit tests use fake `pg_dump`, `age` and `aws`. `ops/test/run-local-pipeline.sh` runs the real ones:

1. a MinIO container (S3 stand-in for B2) and a second throwaway Postgres start on localhost;
2. `ops/backup.sh` dumps the local Supabase database (through the session-mode pooler when
   `SUPABASE_DB_POOLER_URL` is set), encrypts to a throwaway age key, uploads;
3. the stored object is checked (age header, `check-stored-dump.ts` from the listing, `retention-check.ts`, decrypt with the
   throwaway key and `pg_restore --list`);
4. `ops/restore-test.sh` restores a fresh dump into the second Postgres and must print `PASS`.

The `db` job in `ci.yml` runs it after `supabase start` and the migrations, with the
PostgreSQL client of the same major version as the local database and `age` installed as in `backup.yml`:

```yaml
      - name: Backup and restore pipeline against real tools
        env:
        run: SUPABASE_DB_POOLER_URL="$LOCAL_POOLER_URL" bash ops/test/run-local-pipeline.sh
```

`backend/supabase/config.toml` enables the local pooler in session mode (port 54329). The local Supavisor tenant
is fixed by the CLI as `pooler-dev` (Supabase CLI v3.7.0 source, `supavisor.service.ts`), so the user is
`postgres.pooler-dev`; the job reads the URL from `supabase status` when it is reported and connection-tests it
first. The spike against the **hosted** pooler is a manual run once the owner's secrets exist: run `backup.yml`
and `restore-test.yml` once with `workflow_dispatch` and record the result here.

Result of the spike: **local session pooler: PASS** (CI run 50491120059: `ok` from backup.sh, `PASS` from
restore-test.sh). **Hosted Mumbai pooler: not run yet** (needs `SUPABASE_DB_POOLER_URL` in `ops`).

**Hosted function secret `WEB_ORIGIN`.** The hosted `create-invite` needs `WEB_ORIGIN` (the production web origin, `https`, no trailing slash) as an Edge Function secret, or it answers 500. This is not a GitHub secret: the owner sets it with `supabase secrets set WEB_ORIGIN=https://<web origin>` (see docs/OWNER_SETUP.md).

## Release and web deploy (devops-release, 22 Dec 2026; STORY-089, ADR-009)
Owner steps: docs/PROD_SETUP.md steps 6, 8 and 10. Both workflows have `permissions: {}` at the top, pinned actions, and neither runs without the owner's variables.

### `release.yml` (changed 22 Dec 2026 after the security review of PR #118)
- **Start:** `workflow_dispatch` only (input `version`, `MAJOR.MINOR.PATCH`), from `main`, on a commit with a green full `ci.yml` run of its own, manual or nightly (`release-green.mjs`; `build` has `actions: read` for it). There is **no tag trigger**: the draft release is created with `--target <sha>` and GitHub creates the tag `v<version>` when the owner publishes. Guards on `build`: `github.ref == refs/heads/main`, `github.actor == github.repository_owner`, the variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `WEB_ORIGIN` exist.
- **Owner setting (cannot be set by an agent):** environment `production`, Deployment branches and tags = Selected branches, `main` only, no tag pattern. The signing job's protection rests on it, because the workflow file of any other ref could otherwise reach the secrets after one approval.
- **Three jobs.**
  1. `build` (contents: read, **no environment, no signing secret**): no pnpm, turbo or Gradle cache is restored (the setup action is not used; `setup-gradle` has `cache-disabled`; Gradle runs `--no-build-cache`); fails if a dotenv file exists in `apps/web` or `apps/mobile` (Vite and Expo load them, and a test flag in one turns the production checks off) or if any `EXPO_PUBLIC_E2E*` or `VITE_E2E*` variable is set; PDFium lock and archive checks; `expo prebuild` with `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_WEB_ORIGIN`; `sed` of `versionCode` (`MAJOR*10000 + MINOR*100 + PATCH`, ADR-009) and `versionName` in the generated `build.gradle`; `assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64`. The APK is still signed with the template's public debug key. Checks, none optional: package id is not the test id `dev.fhr.app` and equals `RELEASE_PACKAGE_ID` in `apps/mobile/package-id.ts` (OD-043); `aapt2 dump badging` shows the expected versionCode and versionName; `check:apk` in its default strict mode (target SDK 36, permission allowlist, **no cleartext**, no link scheme but `fhr` and `https`, no development launcher or menu component); `check-release-artefacts.mjs --apk` and `check-no-standin-in-artefacts.ts` on the unpacked APK; `check-apk-pdfium.mjs` against the full lock; `zipalign -c -P 16`; `check-elf-alignment.sh`. Uploads `unsigned-<version>` (APK and `sbom.cdx.json`, 3 days) and outputs the APK's SHA-256.
  2. `sign` (environment `production`, contents: read): **no checkout, no pnpm, no Gradle, no install step**. Downloads the artifact, compares the SHA-256, uses the newest Android build-tools already on the runner image (fails below 35, which `zipalign -P 16` needs), writes the keystore with umask 077, runs `apksigner sign` (passwords through `env:`, no `set -x`), removes the key file (and again in an `always()` step), then checks one signer, not the debug certificate, the versionCode, and `zipalign -c -P 16`. Uploads `release-<version>` (APK, `SHA256SUMS`, SBOM; 30 days). The four secrets are `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
  3. `draft-release` (contents: write, no environment, no signing secret): `gh release create v<version> --draft --target <sha>`. Never publishes.
- The SBOM comes from `pnpm sbom --sbom-format cyclonedx --lockfile-only --prod` (pnpm 12.30.1 `--help` read 22 Dec 2026). An artifact of a public repository can be downloaded by anyone signed in to GitHub who finds it: the APK holds only public values and is signed, but do not treat the artifact as private.
- **Not yet verified on a runner:** the signing step (apksigner replacing the template's debug signature), the build-tools found on the image, the version `sed`, and `gh release create`. Each is read back or fails loudly.
- The STORY-085 guard test (in `ops/test`) forces every workflow with "deploy" or "release" in its name to contain `check-no-standin-in-artefacts` and to avoid the test-switch names, which is why these files test for `^(EXPO_PUBLIC|VITE)_E2E` by pattern.

### Values a production build needs (23 Dec 2026)

`scripts/ci/check-build-values.mjs` is the list; a missing or blank value fails the build and names it (never the value). So does the made-up privacy contact of the test builds: an address at a domain reserved for examples (RFC 2606), or a name that starts "Example" or "Test". An address without one "@" and a dot in its domain fails too. `release.yml` no longer skips silently when a variable is unset.

| Set in GitHub (repository level) | Android (`release.yml`) | Web (`deploy-web.yml`) |
| --- | --- | --- |
| variable `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | `EXPO_PUBLIC_SUPABASE_URL`, `..._PUBLISHABLE_KEY` | `VITE_SUPABASE_URL`, `..._PUBLISHABLE_KEY` |
| variable `GOOGLE_WEB_CLIENT_ID` | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `VITE_GOOGLE_WEB_CLIENT_ID` |
| variable `WEB_ORIGIN` | `EXPO_PUBLIC_WEB_ORIGIN` | not read |
| variable `VITE_STORAGE_ORIGINS` | not read | `VITE_STORAGE_ORIGINS` |
| secret `PRIVACY_CONTACT_NAME`, `PRIVACY_CONTACT_EMAIL` | `EXPO_PUBLIC_PRIVACY_CONTACT_*` | `VITE_PRIVACY_CONTACT_*` |

The contact values are secrets only to keep a name and email address out of the public log (OD-029); they are visible in the built app. The app does not show them yet (docs/STATUS.md). `release.yml` also runs the release-only text gates (`FHR_RELEASE_GATES=1`, RELEASE_GATES.md), so a release fails while a consent or policy text holds a placeholder or promises an unbuilt feature. The Playwright release-only check in `e2e/web/STORY-091-privacy-policy.spec.ts` is not run by any workflow.

**The gates must run, not only not fail (STORY-112 AC5).** Both workflows start the gates with `node scripts/ci/run-release-gates.mjs test/<file>...`,
which reads Vitest's JSON report and fails on a failed, skipped, pending or todo check, on a named file that did not run, and on a file where nothing
passed. The one allowed skip is the STORY-091 note that stands in for the placeholder gates on a pull request. A new release-only check needs no
change here; a new gate FILE is added to the command in both workflows. Pull requests run none of this and need no owner setting (AC6).

### `deploy-web.yml` (changed 22 Dec 2026 after the security review of PR #118)
- **Start:** a manual run from `main` only (`target` preview or production), by the owner. **No push trigger.** Needs the repository variables `PAGES_PROJECT_NAME` and `CLOUDFLARE_ACCOUNT_ID`; without one the build job fails before building and names it (STORY-112 AC3; `check-build-values.mjs web`). The `production` secret `CLOUDFLARE_API_TOKEN` is read only after the build: without it the run ends green with "Not deployed".
- **Token:** `CLOUDFLARE_API_TOKEN` exists in environment **`production` only**; every deploy, preview or production, runs in `production` and waits for the owner. There is no token in `preview`: a Cloudflare Pages token cannot be limited to preview deployments (no such scope was found; developers.cloudflare.com was unreachable, so this is not verified against its page), so a token in an unapproved environment could deploy production. The token is read in the gate step (to see whether it exists) and the upload step only; not at job level, not during the install.
- **`build` job** (contents: read, no environment, no deploy token, no cache restored): checks the values below (`scripts/ci/check-build-values.mjs web`), fails on any dotenv file in `apps/web` or `apps/mobile` or any `VITE_E2E*` variable, runs `pnpm --filter @fhr/web build`, then `check-release-artefacts.mjs --web`, the standin scan and a check that `dist/_headers` holds the CSP; uploads `web-dist` (7 days). Run locally on 22 Dec 2026 with dummy values: build ok, scan "clean", `_headers` has the CSP with the Supabase and both storage origins; without `VITE_STORAGE_ORIGINS` the build fails with the documented message.
- **Release-only text gates:** a `production` deploy runs `ops/test/STORY-091.release-texts.test.ts` and `STORY-091.release-signoffs.test.ts` with `FHR_RELEASE_GATES=1` before it builds, as `release.yml` does (RELEASE_GATES.md G25), so it fails while the privacy texts are unfinished. A preview deploy skips them.
- **`deploy` job:** sparse checkout of `deploy/wrangler` only, then `npm ci --ignore-scripts` from the committed `deploy/wrangler/package-lock.json` (wrangler 4.176.2, written from the npm registry on 22 Dec 2026: published 2026-12-21, "MIT OR Apache-2.0", node >=22.19.0; lockfile integrity `sha512-3u1e4YVq...evaH0A==`), checks the installed version equals the pin, and runs `wrangler pages deploy dist --project-name --branch --commit-hash --commit-dirty=false` with telemetry off (`WRANGLER_SEND_METRICS=false`, a name present in the package's source). The command and the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` names were read from that version's `--help` and source. `cloudflare/wrangler-action` was not used: its releases could not be read here.
- `deploy/wrangler` is not a pnpm workspace package and Dependabot does not watch it (add an npm entry for `/deploy/wrangler` to `.github/dependabot.yml` if the owner wants updates; not done here). To bump: edit `package.json`, run `npm install --package-lock-only --ignore-scripts` there, and read the new version's npm metadata.
- **Not yet verified on a runner:** the whole deploy job. Whether Pages treats `--branch main` as production depends on the project's production-branch setting (PROD_SETUP step 6).
- **Invite App Link file (STORY-067 AC10, ADR-013; 25 Dec 2026).** After the web build, `apps/mobile/scripts/write-assetlinks.ts apps/web/dist` writes `.well-known/assetlinks.json` from the package id in `apps/mobile/app.config.ts`, the repository variable `ANDROID_APP_LINK_CERT_SHA256` and `WEB_ORIGIN`. `release.yml` builds the app from the same three. Variable not set: no file, and a notice "App Link off". Set but not in the `AA:BB:...` form, or holding the Expo template's public test key (security AS1): the web deploy and the release build both fail. The artifact upload has `include-hidden-files: true`, because `.well-known` is a hidden folder that `actions/upload-artifact` leaves out by default (its `action.yml` at the pinned commit); wrangler 4.176.2 does not ignore it (the ignore list in its package).
- After a **production** upload, `ops/check-assetlinks.ts` fetches `WEB_ORIGIN/.well-known/assetlinks.json` (6 tries, 10 s apart) and fails unless it is 200, no redirect, `application/json` and the file just built. With the link off, the same step (`--off`) fails if an earlier file is still served; a 404 or the app's page is fine. A preview is not checked: it has another address.
- Why that check and no `_headers` rule: Android wants `application/json`, HTTPS and no redirect (https://developer.android.com/training/app-links/configure-assetlinks, read 25 Dec 2026). Pages serves an existing file before its single-page fallback, which answers a missing one with `index.html` and 200 (Cloudflare docs repository, `pages/configuration/serving-pages.mdx`, production branch, read 25 Dec 2026). The repository has no `_redirects`; the `/*` headers (CSP and the rest) do not change the content type. **UNVERIFIED** until the first production deploy: that Pages sends `application/json` for this file (the docs read do not say); the check settles it.

## One round, every failure; a fast Android loop; a stale-revert guard (devops-release, 23 Dec 2026)
Why: overnight each feature PR took 4 to 13 rounds of 40 to 60 minutes, and most rounds found one failure while hiding the rest.

### 1. Every failure in one round
- **Chosen: pull requests no longer cancel themselves.** The `fail-fast` job (docs above, "fail-fast: stop a failing PR run early") is now **opt-in**: it runs only when the PR carries the label **`fail-fast`**. Without the label a failing `unit`, `db`, `functions`, `golden`, `web-e2e` shard, `android` or `security` job leaves the others running to the end, so one round lists everything that is broken. The old label `no-fail-fast` no longer does anything.
- **Cost:** a PR that is broken early now spends the runner time of the jobs that would have been cancelled. GitHub-hosted runners for a public repository: whether the minutes are free was **not verified**; docs.github.com was not reachable from the session that wrote this (check at https://docs.github.com/en/billing and note the date). The repository is public and the budget is $0 a month, so if the owner finds minutes are not free, put the label `fail-fast` back on as the default (a one-line change to the `if:` of the `fail-fast` job).
- **main, nightly and manual runs** never had the cancel (the job is `pull_request` only) and are unchanged: they already run every job to the end. `fail-fast: false` on the web-e2e matrix is unchanged.
- **Summary kept and extended:** `report-failure` still opens or updates the `ci-failure` issue on main and nightly. New job `pr-failure-summary` (pull requests only, no permissions, no secret, not a required check) writes a table of every job result of the round and the list of failed jobs to the run summary.

### 2. Fast Android loop: `android-flows.yml`
- **Start:** Actions, android-flows, Run workflow. Inputs: `ref` (branch, tag or commit), `flows` (flow names in `e2e/mobile`, space separated, without `.yaml`), `seed` (one group, below), `identity` (optional: the test sign-in identity to set after the seed, for example `owner`), `flow_env` (optional `KEY=VALUE` pairs passed to every flow with `-e`).
- **Seed groups:** `none`; `joined` (member "sister", as the smoke flow; sets her identity); `invites` (fresh and used invite links, passed to the flows as `INVITE_LINK` and `USED_INVITE_LINK`; sets sister); `s3:<command>` (a command of `e2e/support/seed-slice3.ts`, for example `s3:seed-owner-family`); `person:<command>` (`seed-person-choice.ts`, for example `person:seed-family-people`); `b:<command>` (`seed-s5b.ts`, for example `b:seed-emergency-offline`; the ids it prints are passed on); `s5a:<command>` (`seed-s5a.ts`, for example `s5a:seed-upload-roles`; `WHO`, `VIEWER`, `PERSON_ID`, `OWNER_PROFILE` are passed on). The seed runs once before the first flow; to run a flow that changes its own data twice, start the workflow twice. An unknown group or flow name stops the run with an error.
- **What it does:** the same build as the `android` job (x86_64 only; pnpm, Gradle and AVD caches as there, read from `main`'s cache), the same local backend, with the test sign-in provider, trust shim, MinIO and Edge Functions started by `scripts/ci/e2e-backend.sh` (and the two dummy Auth values by `scripts/ci/e2e-env.sh`), then `FLOWS_ONLY=... bash scripts/ci/run-maestro.sh english`: the harness's setup (adb shims, bounded adb, device recovery, flow diagnostics), the seed, then only the named flows, one result line each (`PASS` or `FAIL`); the job fails if any flow failed. Expected time about 15 min (build 8 to 10 min, emulator 2 min, flows). On a failure the step "Upload Maestro output and screenshots" keeps `maestro-out` (per-flow JUnit file, Maestro's debug output with the view-hierarchy dumps and logs, the failure diagnostics) for 7 days.
- **Limits by design:** `contents: read`, no `environment:`, no `secrets.`, no deploy, no write permission, no artifact except the Maestro output. It reads flows, seeds and scripts from the branch it checks out and changes none of them. It is not a required check and does not replace the full CI: use it to try a flow fix, then let the PR's CI run.
- **Keep in step:** `scripts/ci/e2e-backend.sh` and the build steps of `android-flows.yml` copy the `android` job of `ci.yml` (stack start, provider, shim, MinIO, functions, E2E flags, PDFium gates, prebuild, Gradle, Maestro install, AVD cache). When that job changes, change the copy. The words "stand-in" and the provider's script names appear only in `ci.yml`, `scripts/ci/` and tests because a guard test allows nothing else.
- **Not yet run on a runner.**

### 3. Stale-revert guard
- **What it catches:** a PR built from a stale checkout or a bad merge resolution that puts back an older version of a file main already changed, or deletes a file main has (PR for S5-B9: commit `92a1ffb` took 45 files back, workflows, design docs, stories, amendment scripts, adb helpers; `2b8d34a` restored them). The diff view shows it as ordinary changes, and CI passes because the old files are self-consistent.
- **Where:** a step "Stale-revert guard" in the `security` job on pull requests (the `security` job is a required check, so it blocks the merge). It fetches full history and `origin/main`, makes sure the PR's head commit (`github.event.pull_request.head.sha`, fetched by SHA if absent, a failure if it cannot be had; `scripts/ci/fetch-pr-head.sh`, not `refs/pull/<n>/head`, which GitHub can be late to create) is in the clone, then runs `node scripts/ci/check-stale-revert.mjs --base origin/main --head <that SHA>` (the PR's own head, not the merge commit the job checked out). Locally: `git fetch origin && node scripts/ci/check-stale-revert.mjs`.
- **Rule 1 (resolution):** for every file whose content at the PR head differs from `origin/main` (or is missing): take the newest commit on main that touched it. If that commit is already an ancestor of the PR head, the branch has merged main's latest version, so the difference was put there by the branch; it is intended only if one of the PR's own non-merge commits (reachable from the head, not from main) touched the file. Otherwise it is reported by name. A file whose newest main commit is not in the branch is just behind main and is never reported. This catches a file deleted or reset only by a merge resolution.
- **Rule 2 (one commit, many files):** a commit made from a stale tree "touches" every file it reverts, so rule 1 sees an intention. An own non-merge commit is reported if its parent still held main's newest version of at least **5** files and it deletes them or sets them to an older version main had, and those files are still not main's version at the head (a later commit that restores them clears it). Putting the words `allow-revert` in that commit's message states that it is meant (a feature removal, a deliberate rollback).
- **Output:** file names and the reason only, never content.
- **Tested** on `feat/s5-b9-reports` against the current `origin/main` (23 Dec 2026): at `92a1ffb` it fails, naming commit `92a1ffb` and 44 files (its message says 45; the tool counts files whose parent held main's newest version); at `b756d23` (just before the restore) it fails the same way; at `2b8d34a` (the restore, which is `8ccd702^`) and at `8ccd702` it passes. Self-test on throwaway repositories: `scripts/ci/check-stale-revert.test.mjs` (a branch behind main passes; a file deleted only by a merge fails and is named; an intended deletion passes; five files taken back by one commit fail, and `allow-revert` lets it pass).
- **Limits:** a revert of fewer than 5 files by a single commit that also touches them is not caught by rule 2; a stale commit on a branch that main later changes again (so the newest main commit is not yet in the branch) is not reported until the branch merges main, and is then reported if it is still wrong.

## Android in parallel parts (devops-release, 23 Dec 2026)

The flows no longer fitted one job (PR #94 to #121: A8 starts 26 min into the flows step, A8 and A9 add about 35 min). The `android` check is now three jobs:

| Job | Check name | What it does |
|---|---|---|
| `android-build` | `android (build)` | The one E2E APK and every gate on it (PDFium lock and attestations, dependency audit, 16 KB, permissions), then a second prebuild with the release package id and a compile of the app's Kotlin and Java (`scripts/ci/check-release-id.sh`, no signing secret; added time not measured yet, step limit 12 minutes). The APK is signed with the Expo template's public debug key. Uploads the artifact `android-e2e-apk` (APK, web engine decisions, the backend key and address built into it; 1 day) |
| `android-part` (matrix) | `android (<part>)` | One emulator each, its own local backend, the flows of one part. Stops at once if its backend key or Docker gateway differs from the ones built into the APK |
| `android` | `android` (required, name unchanged) | Passes only if the build and every part succeeded, or `changes` says Android is not affected. Runs with `always()`, so a cancelled run fails it instead of leaving it skipped |

Not affected: the build and the parts are skipped (no runner is taken) and `android` passes.

### Parts, and how to add a flow
`scripts/ci/android-parts.sh` is the list. A **group** is a function `group_<name>` in `scripts/ci/run-maestro.sh`; a **part** is a list of groups. To add a flow, put it in a group; to add a group, write the function and name it in one part (and in the matrix of `ci.yml` if the part is new). `scripts/ci/android-parts.test.mjs` (job `lint-types`) fails when a flow or driver in `e2e/mobile` is run by no part, when a group is in no part or in two, when the matrix differs from the list, or when `android` could pass without all of them. The test's `NOT_RUN` list is empty: every flow runs.

A failed group does not stop its part (`scripts/ci/run-groups.sh`, self-test `test-run-groups.sh`): every group runs, each in its own subshell, the device is reset after a failed one, and the part ends red with one "Android groups failed" line naming them all. It stops early only if the emulator no longer answers ("Emulator gone").

| Part | Groups | Job, minutes (PR), expected |
|---|---|---|
| `core` | sign_in, about_you, error_boundary, whose_reports, values_to_check, account_rights, (nightly_lock5), (design) | 27 |
| `records` | emergency (cards, sign-out wipe, locked link), trends | 26 (groups measured at 11.9 and 8.0 min, job 159136939120) |
| `source` | source_links (STORY-015, STORY-084 at the normal font size; secure windows, Calm, viewer) | 27 |
| `source-font200` | source_links_font200 (the same owner's flows at 200% font), reports, update_check | 27 |
| `upload` | a7_upload (driver, kill, stages, canary, lock across the picker), text_size (STORY-001: the text size changes while a report is being added) | 20 before text_size; 24, a guess, with it |
| `suggestions` | a8_suggestions | 25 |
| `duplicates` | a9_duplicates, a12_save_values, (nightly_slice3) | 27 |
| `device` | calm_first_run, disclaimer, family_exits, guide_pictures (STORY-111, the pictures of the install guide), a7_instrumented, pseudo-locale boot (quarantined), engine self-test | 23, before guide_pictures (about 2 more, a guess) |
| `corrections` | corrections (STORY-114: correct a value at both font sizes, Calm, secure window, viewer) | 22, not measured |
| `corrections-rest` | corrections_rest (STORY-114: conflicts, failed save, missing source, remove report) | 20, not measured |
| `appearance` | appearance (STORY-102 live checks; nightly also the night-mode and cold-start matrix), value_rows (STORY-107) | 20, a guess: neither group has run in CI |
| `check-notices` | check_notices (STORY-014: Yes and No keep their place when the offline note and the save error appear; both looks, both font sizes, 320x640), a117_auto_accept (STORY-117: a sure value goes into Trends without a check and is corrected; Standard, then Calm at font scale 2.0) | 16 before STORY-117 (run of 25 Dec); 24, a guess, with it |

A part's job is about 6 min of setup and emulator boot, then its flows. The figures come from the flow timestamps of the part jobs of commit c081718d (24 Dec 2026), some of which stopped early at a failure; the STORY-114 figures are guesses from the flow lengths. The step limit is unchanged (45 min). The aim is 30 min or less per part: check the timings tables of the first run.

Groups in brackets do nothing on an ordinary pull request. Each group seeds what it needs. `a8_suggestions` and `a9_duplicates` call `a7_prepare` first (fixtures pushed, one pick from Downloads), because they relied on the upload flows having done that on the same emulator. A failure now stops only its own part; the other parts still report.

### Time and runner minutes (estimates until a run measures them)
- **Wall clock per pull request, without queueing:** about 1 min (`changes`, images) + 11 (build) + the longest part (about 27) = about 39 min. In one job the flows step alone passed its 40 min limit with no failing test (job 158379287114).
- **Runner minutes per pull request:** each part repeats about 6.5 min of setup and 2 min of boot; twelve parts and the build are about 310 runner minutes, estimated.
- **Concurrency:** GitHub Free allows 20 standard hosted runners at once ([Actions limits](https://docs.github.com/en/actions/reference/limits), read 23 Dec 2026 from the page's source, `github/docs` `content/actions/reference/limits.md`). A pull request run now needs up to about 20 jobs before the parts (12 of them web shards) and 12 parts after, so one pull request can already queue for a few minutes, and a second one will.
- If `suggestions` is over 30 min when measured, the STORY-011 driver (protected) needs a switch for running half of its flows; that is an amendment for the qa-lead.

### Instrumented tests of the intake module
`android-build` builds their test APK (`:fhr-intake:assembleDebugAndroidTest`, one retry after 60 s) and hands it over in `android-e2e-apk`; the part that lists `a7_instrumented` installs it and runs `am instrument` ([Android Developers, "Test from the command line"](https://developer.android.com/studio/test/command-line), read 24 Dec 2026). That part runs no Gradle and no Expo prebuild, so it downloads no Maven dependency (job 159214883101: 429 from Maven Central for `junit` and `hamcrest`). `am instrument` exits 0 on a failed test, so the step passes only on `OK (n tests)` with n at least the number of `@Test` in the sources (`scripts/ci/instrumented-tests.test.mjs`). Without `A7_TEST_APK` (the fast loop, a local run) Gradle runs them as before. The added build time in `android-build` is not measured yet.

### Maven Central mirror in CI
**Problem.** Maven Central answered the runners with 429 for `junit`, `hamcrest-core` and the debug `hermes-android` AAR, three tries in a row (PR #173). Gradle does not go on to another repository after a 429, and more retries do not help: Sonatype describes the 429 as a limit on the aggregate traffic of a network or platform and advises a cache or repository manager instead of retrying ([central.sonatype.org/faq/429-error](https://central.sonatype.org/faq/429-error/), known from a search summary of 24 Dec 2026: the page itself is not reachable from the authoring machine).

**Change.** `scripts/ci/gradle-central-mirror.init.gradle`, copied into `~/.gradle/init.d` by `android-build` and `android-flows.yml`, points every Maven Central repository at `https://maven-central.storage-download.googleapis.com/maven2/`, Google's hosted copy ([its index page](https://storage-download.googleapis.com/maven-central/index.html), read 24 Dec 2026: mirrored 12 times a day; "This is not an officially supported Google product"; no account and no terms stated). Central is not kept behind it, because a lookup that fell back to Central could meet the 429 again. So a version published in the last hours may be missing from the mirror; our versions are pinned.

**Trust.** The project has **no Gradle dependency verification** (no `verification-metadata.xml`): Gradle accepts the bytes the repository serves over HTTPS, and the osv audit checks names and versions, not bytes. The mirror is therefore used only for builds that are never shipped (CI and `android-flows.yml`). Its files, and the Gradle cache made from them, do not reach `release.yml`.

**Checked 24 Dec 2026** (Gradle 8.14.3; CI uses 9.4.1): `junit-4.13.2.jar`, `hamcrest-core-1.3.jar` and `hermes-android-260318099.0.5-debug.aar` have the same SHA-256 from the mirror, `repo.maven.apache.org` and `repo1.maven.org`, and their published `.sha1` (and the AAR's `.sha256`) match. `release.yml` does not use the mirror: it builds from Central with no cache, so it has the same exposure (next heading).

**Cache.** `setup-gradle` saves on `main` (also after a failed step) and is read-only on pull requests. No job on `main` had ever downloaded the debug variant or the test dependencies for `android-build`; with the test APK built there, `main` saves them.

### Release day: Maven Central answers 429
`release.yml` takes every Maven Central file from Central itself, with no mirror and no restored cache (security: no path from either into a shipped APK while nothing checks checksums). The Gradle release build therefore tries up to 4 times, 5, 10 and 20 minutes apart (`retry.sh --tries 4 --delay 300`; only network errors are retried). Files downloaded by one try stay on the runner for the next. The step allows 90 minutes and the job 120; this has not been run.

**If it still fails** (the log says `Received status code 429`): nothing was signed and no draft exists, so the same version number can be used again. Wait until the next day, then open the run and choose **Re-run failed jobs** (a new runner; do not repeat it several times in a row, which may extend the block). If the second day fails too, stop and tell the team lead. Do not add the mirror or a cache to `release.yml` to get past it.

**Why not dependency verification yet.** It would make the mirror safe for releases: `gradle/verification-metadata.xml` with SHA-256 values, copied into the generated `android/` folder by a config plugin. The file has to be written by a real resolution of every configuration of the release build (`--write-verification-metadata sha256`), which needs the Android SDK: not available where this is written, so a CI job would have to write it from Central, a person would have to review it, and every dependency change would need a new one. None of that is proven, so it is not in the first release.

### Failure output
Each part keeps what the one job had: the redacted diagnostics of a failed flow, the functions log report, the `fhr-flake` and device annotations (the flake ledger reads every job), a timings table, and its own artifact `maestro-output-and-screens-<part>`.

### Driver mode of the fast loop
`android-flows.yml` takes `groups` (for example `a8_suggestions a9_duplicates`): the groups run as in CI, with their fixtures, seeds, drivers, database checks and exit status (up to 75 min). `flows` is the old mode; give one of the two. The `boot_*` groups are boots of their own and are not run there.

## Engine self-test: what ended the driver (devops-release, 23 Dec 2026)

Job 158359465552 (PR 142): `Device server died during 'viewHierarchy'` 45 s into the self-test, with the app alive at stage `memory`. The cause is **not known**: the step's log filter dropped the lines that would say it. It now also prints, on failure (`scripts/ci/engines-diagnostics.sh`): the emulator's memory at the start, every 5 s while the flow ran and at the failure; the system's lines about processes killed or died and low memory (including the events buffer); kernel out-of-memory lines; and whether the driver is still running. After each failed attempt it prints the errors and stack of `maestro.log`, the command status and the device's warnings, and before each attempt the device's uptime, load, free memory and front activity. No retry and no longer timeout for this message: it could hide a memory fault in the app.

It happened again (job 158901862606, PR 161), at the same stage, with the low-memory killer active. Memory is stressed on purpose there, and the driver was only polling the screen, so **the driver is no longer used while the self-test runs**. The flow only starts the app and opens the link (amendment `amend-engines-driver-free.mjs` in `docs/testing/s5-protected-amendments/`, applied by the team lead). The script then waits over adb (`scripts/ci/engines-wait.sh`, 600 s): it passes only with the app process alive and the **finished** report in `files/engines-report.json` (all sections, no `stage`; `engines-report-finished.mjs`). The app writes that as its last act before the screen shows `done`, so it proves what the flow asserted. A half-way or partly written report, a gone app or a silent device fails. A self-test that fails inside the app now shows as the 600 s limit, with the last stage printed. Self-test: `engines-wait.test.mjs`.

**Pictures (STORY-126, 2 Jan 2027).** The self-test has a part `pictures`: Android's own JPEG decoder and encoder with a good, a damaged and a cancelled picture (`docs/testing/STORY-126-android-picture-check.md`). It runs in the same boot, in the part `device`. `watch-picture-process.sh` runs on the emulator beside it and looks at the process of the isolated service, which the app cannot see; `picture-processes.mjs` puts that into the report, and `check-pictures.mjs` is the gate (self-test: `check-pictures.test.mjs`). The watcher's lines are in the artefact `engines-report` (`picture-process.txt`). Time: the self-test took 72 s before (job 164820916747); the part adds about 30 to 60 s, a guess until a run measures it, and the three files about 5 s to `android-build`.

## Compliance sign-off gates for consent texts (devops-release, 23 Dec 2026; security review of PR #119)

A sign-off is a line `signed-off <version> compliance-reviewer <yyyy-mm-dd>` in `docs/compliance/consent-signoffs.txt`. The name in it is only text: the pull request that adds the line is the control.

| Where | Rule |
|---|---|
| `release.yml`, and `deploy-web.yml` for `production` | Every version in `CONSENT_VERSIONS` (all five kinds) has a line (`ops/test/STORY-091.release-signoffs.test.ts`, run with the placeholder gate) |
| `deploy-web.yml`, preview | Not blocked; the job summary lists what is not signed off |
| `ci.yml`, `lint-types` | `scripts/ci/consent-signoffs.mjs check`: a migration that writes `consent_text_versions` needs a line for every version, as literal rows. No insert is excused: `KNOWN_UNSIGNED` is empty, and the disclaimer (`20261222045000`) has its line since 23 Dec 2026 |
| `publish-consent-texts.ts --apply` | Committed sign-off, and `HEAD` is in `origin/main` |

SQL typed by hand in the Supabase dashboard is outside all of these.

## Documents that tests read (devops-release, 23 Dec 2026)

A pull request that changes only documentation runs `lint-types` and `security`. The exceptions are `DOC_INPUTS` in `scripts/ci/changes.mjs`: `docs/INSTALL_GUIDE.md` also runs `unit` (STORY-111), `docs/compliance/consent-texts/` also runs `unit` and `web-e2e`, and the rest of `docs/compliance/` also runs `unit`. No test result is replayed: `turbo.json` caches none (see "Turborepo results are not reused"). A new test that reads a document on every pull request adds it to `DOC_INPUTS`; `scripts/ci/changes.test.mjs` fails for an `ops/test` file that does not.

## Migration versions (devops-release, 20 Dec 2026)

S4-4 and S4-7 both created `20261220210000_*.sql` on parallel branches; nothing failed until both were merged. The Supabase CLI keys a migration by the digits before the first `_`, so two files with one version break `db reset` or skip one of them.

- **The check** (`scripts/ci/check-migrations.mjs`, called by `check-repo-hygiene.mjs`, so the `security` job runs it on every PR; unit test `check-migrations.test.mjs`, run in the same step): fails if two tracked files in `backend/supabase/migrations` share a version, or if a version is not exactly 14 digits followed by `_`. It names both files.
- **Order against main** (added after the deploy of #15 failed: S4-3's `20261220170000` merged after S4-1's `20261220180000` was already deployed, and `supabase db push` refuses an older version): `check-migrations.mjs` also fails when a migration file this branch adds (present in `HEAD`, absent from `origin/main`) has a version lower than or equal to the newest on `origin/main`. It compares the two trees, not history, so the `security` job needs only `git fetch --no-tags --depth=1 origin +main:refs/remotes/origin/main` (a few KB; cheaper than `fetch-depth: 0` or a 50-commit fetch, and it works on the PR merge commit, whose parents a shallow checkout does not have). If `origin/main` cannot be resolved (no fetch, a fresh clone) it prints a `::warning title=Migration order::` and skips; `FHR_BASE_REF` changes the base. On a push to main the branch is main, so nothing is "added". Tests: `check-migrations.test.mjs` (pure function and a temporary git repository).
- **What it cannot see:** it checks one branch. Two PRs that each add `20261220210000_*.sql` pass separately and clash only on the second merge. Two settings would catch that, and both are owner settings that I have **not** changed: branch protection's "Require branches to be up to date before merging" (the second PR must merge `main` in, and then fails the check), or a merge queue (CI runs on the merged result). Either costs a re-run per merge.
- **The rule that prevents it:** each slice PR gets its own migration timestamp range, assigned by the team lead when the work starts (for example `2026122021xxxx` for one PR, `2026122022xxxx` for the next). Take versions only from your range. The line is in `docs/team/TEAM_LEAD.md`, "Branches and PRs".

## Local fast loop and robust infrastructure (devops-release, 20 Dec 2026)

Two owner complaints: agents wait 15 to 25 minutes per CI run, and the test infrastructure fails in new ways every run. This section is the answer to both.

### Local fast loop: `pnpm test:local`

One command for the cloud sandbox (Docker works, no `/dev/kvm`, Chromium preinstalled at `/opt/pw-browsers/chromium`, no Firefox or WebKit download).

```
pnpm test:local <part>... [files] [--keep] [--no-build] [--grep <text>] [--repeat-each N] [--fresh-stack] [--down] [-- <playwright args>]
parts: unit | db | int | web | all     (web is Chromium only)
files: a path picks its part: an *.int.test.ts file under backend/supabase/functions/tests or ops/test runs `int`,
       a *.spec.ts file under e2e/web runs `web`, any other *.test.ts runs `unit`
```

What it does (`scripts/ci/test-local.sh`): takes this worktree's lock (`FHR_LOCK_WAIT` seconds, default 900; only two runs in the same worktree wait for each other);
reuses this worktree's running Supabase stack or starts it with `start-supabase.sh`; for `int` and `web` it starts the stand-in provider, applies the trust shim, serves the Edge Functions with
`serve-functions.sh` and the same env file layout as CI (random `JOB_SECRET`, `WATCHDOG_SECRET`, `RATE_LIMIT_HMAC_KEY`, `FHR_TEST_OIDC_JWKS_URL`), builds the E2E web app **outside the repository** (`$FHR_SANDBOX_TMP/web-dist`),
serves it on 4173 and runs Playwright with `FHR_CHROMIUM_PATH` pointing at the preinstalled Chromium. Every start waits on a real readiness signal with a bound. It prints one summary table and exits non-zero on any failure.
Without `--keep` it then stops what it started (by pid), removes the CA from the Auth container and stops a stack it started itself; a stack that was already up stays up.
`--keep` leaves the stand-in, shim, functions and preview up: the next run reuses them (13 to 20 s for one story's specs); `pnpm test:local --down` stops them.
**Local font.** Outside CI, on Linux, `apps/web/playwright.config.ts` sets `FONTCONFIG_FILE` to `apps/web/local-font/fonts.conf`, so the browsers of `pnpm test:local web` and `pnpm e2e:web` draw `system-ui` in DejaVu Sans as CI's ubuntu-26.04 runner does (the sandbox would pick Inter, which is narrower).
Without DejaVu Sans one warning line is printed and nothing changes; a `FONTCONFIG_FILE` you set yourself wins. macOS and Windows are not touched.
Logs: `/tmp/fhr-local-<uid>/logs/`. The release-artefact check (`check-no-standin-in-artefacts` on `apps/web/dist`) runs at the end when that folder exists.

Sandbox-only plumbing it handles: the egress proxy re-signs HTTPS, so the edge runtime container cannot download `npm:@supabase/supabase-js` (every function would answer 502 `UnknownIssuer`). The runner fills the edge runtime's Deno cache volume once with a throw-away
container of the same image that trusts `/root/.ccr/ca-bundle.crt` (`warm_functions_cache`); CI runners need none of this.
`ss` is not installed in the sandbox, so `check-ports.sh` is skipped there (`START_SUPABASE_PORT_CHECK=true`); its reason, kernel-chosen source ports during registry pulls, does not apply with cached images.

Measured here (20 Dec 2026): `pnpm test:local int`: 22 backend files, 233 tests, plus 2 ops files, 10 tests, 48 s in total from a running stack. `pnpm test:local web`: 286 Chromium specs in 7.4 min. One story with `--grep` and a warm `--keep` set: 13 to 20 s.

#### Isolation per worktree (20 Dec 2026)

Agents run several loops at once, so nothing in a run is shared with another worktree. Before this change every run used the project `family-health-records`, the ports 54321 and up, one lock and one edge-runtime container: `--fresh-stack` stopped the other agents' stack, and the "an edge runtime container is already running" check tripped on anyone's runtime. Now, from the path of the checkout (`sha1` of it, 8 hex characters):

| What | Per worktree |
| --- | --- |
| Supabase project id | `family-health-records-l<hash>`; its containers, network and edge-runtime Deno volume are `supabase_*_<project id>` |
| Supabase workdir | `$FHR_SANDBOX_TMP/work/supabase`: the repo's `config.toml` with this project id and these ports; `migrations`, `functions`, `seed.sql` and `tests` are links to the repo's, so the code under test is the checkout's |
| Ports | one block of 20 from 20000 to 27999 (below the ephemeral range, so no outgoing connection takes one), claimed with an atomic `mkdir` under `/tmp/fhr-local-<uid>/blocks/` and kept in `ports.env`: API `B+1`, database `B+2`, shadow `B`, pooler `B+9`, function inspector `B+8`, analytics `B+7`, stand-in provider `B+10`, web preview `B+11` (`FHR_PREVIEW_PORT`, which `apps/web/playwright.config.ts` reads; `WEB_ORIGIN` follows) |
| State, logs, lock | `/tmp/fhr-local-<uid>/<hash>/` (700) |
| Trust shim and its proxy container | `fhr-standin-tls-<hash>`, in this project's own network |
| MinIO (S3 stand-in, `minio.sh`) | container `fhr-minio-s3-<hash>`, port `B+12`, bound on this project's network gateway |

Rules the script keeps: it only stops what it started in its own project (`supabase stop --workdir <its workdir>`, containers named `supabase_*_<its project id>`; the retry clean-up of `start-supabase.sh` is scoped the same way through `FHR_SUPABASE_PROJECT`); `--fresh-stack` and `--down` act on this worktree's stack only (`--down` now also stops its stack); the edge-runtime check looks for this project's container only, and removes one that a crashed earlier run of this worktree left; the CI port check (`check-ports.sh`, which may stop `supabase_*` containers on CI's fixed ports) is never run locally. The shared `family-health-records` stack that older runs and other tools use is never touched. Cost: each worktree has its own stack (about 1.5 GB) and warms the function cache once.
If Docker does not answer and no `dockerd` runs (the sandbox machine reboots now and then and does not start it), the loop starts `dockerd` in the background (sandbox only, as root, one starter at a time, log `$FHR_SANDBOX_TMP/logs/dockerd.log`), waits up to 30 s and says so in one line; if Docker still does not answer it stops with a clear message. Tested with stub `docker`, `dockerd` and `pgrep` programs; the real start was not exercised.
The `db` part starts from a known state: before pgTAP it truncates every table of the public schema except the seeded `consent_text_versions`, deletes the auth users and drops the web harness's test-only trigger (so rows that an earlier `int` or `web` run left, such as the sign-in stand-in's invites, cannot make the "no invite exists" checks fail). No `supabase db reset`: that restarts Auth and loses the trust shim. A reused stack also gets `supabase migration up --local` first, so a kept stack started before a pull does not run the old schema (a stale schema failed both `int` and `db`).
`-- <args>` and `--repeat-each N` go to Playwright (web part), for example `pnpm test:local web --grep STORY-067 --repeat-each 5 -- --workers 1`.
`guard.sh` accepts the label `family-health-records-l<8 hex>` next to `family-health-records` (needs the security-engineer's review; sandbox mode still needs every other check).
Database reset (20 Dec 2026): a database made with newer migrations, followed by a merge that adds older ones, makes `supabase migration up` fail with `MigrationMissingRemoteError` ("Found local migration files to be inserted before the last migration on remote database"; `MigrationMissingLocalError` is handled the same), and a stopped stack with an old volume is started by `supabase start` without applying anything, so tests failed with 500s that looked like code bugs. `test-local.sh` now runs `migration up` after both a reuse and a start; on either error it prints one line ("local database is out of order ... resetting THIS worktree's database (<project>), the data is disposable"), stops the stack with `--no-backup`, removes the volume `supabase_db_<project id>` and starts the stack again from the repository's migrations. `--fresh-stack` does the same removal unconditionally, so it really starts from an empty database (before, `supabase stop` kept the volume). The reset refuses any project id that is not `family-health-records-l<8 hex>`, so the shared `family-health-records` stack is never touched. Proof: with a migration `20301231...` applied and `20301230...` added later, the old script ended in `MigrationMissingRemoteError` and `try --fresh-stack`, and the old `--fresh-stack` kept the stale `20301231...` row; the new script printed the notice, restarted and passed pgTAP, `--fresh-stack` left only the repository's versions plus the temporary ones, and the 8 containers of the shared stack were unchanged.

Proof (this session, two worktrees at once, one with `--fresh-stack`): both ran `pnpm test:local int` to PASS (238 backend and 10 ops tests each) on projects `family-health-records-leef5c0eb` (ports 27460 to 27479) and `family-health-records-l7ff8ceb4` (27200 to 27219), and the nine containers of the shared `family-health-records` stack kept their names and creation times. One later run of the first worktree failed `STORY-082` (`processed` 1, expected 0) and passed on the next run with no change: a state-dependent flake in that test, not seen in the other six runs, not investigated here.

#### Playwright system libraries and apt stalls (job 157358420458, 22 Dec 2026)

Web-e2e shard 1 hit the Playwright browser cache and then ran `playwright install-deps` (apt) for 8 min until the step timed out. The log shows 123 packages fetched from `azure.archive.ubuntu.com` in 30 s, then a stall of 3 min 46 s between package 111 and package 112 and a second one after package 123. A healthy hit (job 157414487265) fetches 140 MB in 4 s and the step takes about 32 s. The cache key is fine (it already depends on the Playwright version, `playwright-Linux-1.66.1-chromium-firefox-webkit`); the system libraries are never cached, so every run asks the Ubuntu mirror, which is outside our control.

What changed (`.github/workflows/ci.yml`, web-e2e):
1. `scripts/ci/apt-network-limits.sh` writes `/etc/apt/apt.conf.d/80fhr-network`: `Acquire::Retries "3"`, `Acquire::http::Timeout "20"`, `Acquire::https::Timeout "20"` (apt.conf(5), https://manpages.ubuntu.com/manpages/noble/man5/apt.conf.5.html, read 22 Dec 2026: "Retries: number of retries to perform. If this is non-zero APT will retry failed files"; "timeout sets the timeout timer used by the method; this value applies to the connection as well as the data timeout". That is the Ubuntu 24.04 page; the runner is 26.04 and its page was not checked). The file parses with `apt-config` (checked locally). A stalled download now fails after 20 s and is retried by apt itself, per file.
2. `retry.sh --attempt-timeout <s>`: each try runs under `timeout --kill-after=10`; a try killed for time is a transient failure (`matched=attempt timeout`), retried once, annotated `fhr-flake` and counted in the flake ledger. Limits: 150 s for the libraries only (healthy 30 s), 240 s when the browsers are downloaded too. The step limit is 10 min (was 8) so two tries and the wait fit. Self-tested in `scripts/ci/test-retry.sh` (one stall then ok, two stalls returned, healthy run not retried).

Retry or fix: **retry**, because the mirror and the browser CDN are not ours; it is bounded (one retry), visible (annotation, ledger) and never wraps a test.

#### Playwright system libraries from a .deb cache (22 Dec 2026, second stall)

The apt timeouts and the per-try limit above did not hold: job 157537057807 (PR #94, e6f789a) restored the 2.6 GB browser cache and then ran `playwright install-deps` from 09:49 until the 10 min step limit at 10:00. It needed 187 new packages (140 MB); the mirror delivered them at roughly one package every 20 to 30 s (so the 20 s no-data timeout never tripped) and the 150 s try limit did not end the step, because `timeout` cannot signal an `apt-get` that `sudo` started and the pipe stayed open. Twice in one day, so apt is taken off the hot path instead of tuned.

- `scripts/ci/apt-deb-cache.sh prepare` points apt's package archive at `~/fhr-apt-debs` and keeps downloads (`Dir::Cache::archives`, `APT::Keep-Downloaded-Packages`). Checked locally: a package installed with that setting stays in the directory as a `.deb` and `dpkg -i` puts it back.
- The `.deb` files are cached with `actions/cache/restore` and `actions/cache/save` (same pinned SHA as the other caches), key `apt-debs-v1-<ImageVersion>-playwright-<version>`. `ImageVersion` is set by the runner image (https://github.com/actions/runner-images/blob/main/images/ubuntu/scripts/build/configure-environment.sh, read 22 Dec 2026), so the files always match the image they came from. PRs read the cache main saved, like the browser cache; the first main run after a new image or a new Playwright version fills it, and a miss behaves as before.
- **Hit:** `apt-deb-cache.sh install` runs `dpkg -i` on the files, no network, no apt (limit 240 s). If dpkg fails, a warning is printed and apt is used. **Miss:** `playwright install chromium firefox webkit` (only when the browser cache missed) and `playwright install-deps` through `retry.sh --attempt-timeout 150` with one counted retry; on success the files are saved. `retry.sh` now also stops a leftover `apt-get` (TERM) and runs `dpkg --configure -a` before the second try.
- The step limit is 12 min (was 10) so a miss with a retry still fits; a hit takes seconds. No test timeout was touched. Self-test: `bash scripts/ci/test-apt-deb-cache.sh`.
- **Option B, the official image, was not chosen.** `mcr.microsoft.com/playwright:v1.66.1-noble` and `-resolute` exist (tag list read from https://mcr.microsoft.com/v2/playwright/tags/list on 22 Dec 2026), but the job starts the Supabase stack with Docker, reserves ports with `sysctl` and talks to containers on the host; running the job in a container needs the Docker socket, host networking and privileges, which is a bigger change with more ways to break than caching 140 MB.
- Not proven here: a hit on the runner (the first run only fills the cache). The pieces were checked locally (archive directory kept, `dpkg -i` reinstall, config parses), not the full install on a runner.

#### A failed flow must fail fast (PR #94, job 157556336901, 22 Dec 2026)

The STORY-001 photos flow failed on a real assertion (`id: upload-page-2 is visible`) at 10:41:35, the harness printed `--- upload_* codes of the app after STORY-001-upload-photos`, and then nothing for 28 minutes until the 40-minute action limit; the diagnostics dump of the failed flow never printed. The Maestro run itself is bounded (`timeout`), the helpers around it were not: `print-app-codes.sh`, the diagnostics dump and the device checks call `adb logcat -d`, `adb shell ...` and `adb shell uiautomator` with no limit, and an emulator that has stopped answering makes each of them wait for ever. The log does not show which call blocked (no output follows), so this is the cause by elimination, not by a captured stack; the fix is meant to end the step whichever call it was.

`scripts/ci/adb-bounded.sh` (`install_bounded_adb`, called at the top of `run-maestro.sh`) puts a shim `adb` first in PATH for the harness and for every driver script it starts (including the A7 shims, which resolve `adb` through PATH):
- a normal call is limited to 45 s (`ADB_CALL_TIMEOUT`), install, push, pull, wait-for-device, reboot and emu to 240 s (`ADB_LONG_TIMEOUT`); a call that times out returns 124 and prints one `::warning title=adb call timed out` (never its arguments);
- after 3 timeouts (`ADB_BREAKER_AFTER`) every later adb call fails at once with 124, so the rest of the diagnostics dump takes seconds, prints what it can, and the job fails with its evidence; `kill-server`, `start-server`, `devices`, `version`, `reconnect` and `help` still run;
- nothing about a healthy call changes. Self-test: `bash scripts/ci/test-adb-bounded.sh` (9 cases, in the CI unit step).
Not proven on a runner: the wedge itself was not reproduced. If a later hang shows no `adb call timed out` warning, the blocking call is not adb (look at the last line printed).

#### Edge runtime failures (main run 50623788845)

STORY-085 failed there with `WorkerAlreadyRetired` on `get-about-you` during a burst of about 20 isolate wall-clock terminations, probably a runner stall. `scripts/ci/functions-log-report.sh` now runs in the failure step of `functions`, `web-e2e` and `android`: it prints the counts of `WorkerAlreadyRetired` and `early termination` lines, the first of each with three lines either side, and the last 80 lines (the job ends soon after the failing test, so that is the failure time); the counts go to the job summary; when either is above zero it writes one `::error title=Edge runtime workers terminated::` annotation, which the flake ledger classifies as infrastructure (`edge-runtime-stall`, `scripts/ci/flake-ledger.mjs`, tested) only when the `WorkerAlreadyRetired` count is above zero: early terminations are routine, and counting them called every failed job with a functions log a flake (23 Dec 2026). `[edge_runtime] policy` is unchanged: we watch for a second occurrence first. Self-test: `bash scripts/ci/test-functions-log-report.sh`.

#### Edge runtime workers: why the policy stays `per_worker` (22 Dec 2026)

**What the counts mean.** Nearly every job on 22 Dec 2026 reported `early-termination` 30 to 50 in the serve log, and the failure summary called it "probably infrastructure". It is not a runner stall: web-e2e shard 1 (job 157358420458) logged 34 of them with **no test run**, the first 3 min 18 s after the warm-up requests booted the workers. Reproduced locally on the pinned CLI (3.7.0, `supabase/edge-runtime` v1.82.0): each warmed function logged `wall clock duration warning` and then `early termination has been triggered` about 6 min after its boot, used or not. Under `per_worker` a worker is reused and has a fixed lifetime; a request that arrives while a worker is being retired gets `WorkerAlreadyRetired` (PR #94, web-e2e shard 4, a WebKit sign-in that never reached Home). So `early-termination` is routine turnover and `WorkerAlreadyRetired` is the rare race it causes. `functions-log-report.sh` now says so.

**`oneshot` was tried and rejected (PR #111, job 157477982103).** `policy = "oneshot"` removes the retirement race (every request boots its own worker), but under a burst the runtime cannot boot that many: the protected STORY-062 L1 race test got a 503. Reproduced locally on a bare stack, 100 concurrent preflight requests to one function: `oneshot` answered 44 to 88 percent with 500 and 2 to 8 with 503 (serve log: `WorkerUnavailable: worker did not respond in time`); `per_worker` answered 204 to all 400 requests. The 503 was therefore the runtime, not the database. `oneshot` is not usable here.

**No other key.** The CLI 3.7.0 config schema (read from the binary) has under `[edge_runtime]` only `enabled`, `image`, `policy` (`per_worker` or `oneshot`), `deno_version`, `inspector_port` and `secrets`, and `functions serve` has no worker flag (its flags are no-verify-jwt, env-file, import-map and the inspect ones). A longer worker lifetime or a concurrency limit cannot be set.

**What is left: `WorkerAlreadyRetired`.** It stays a rare race: the CLI's main service retries it only for a request without a body, so a POST is answered by the runtime itself. On 23 Dec 2026 it failed a test's set-up (job 158323583078, `redeem-invite answered 500`). A probe on edge-runtime v1.82.0 with the CLI's served main service (12 POST loops, a 4 s wall clock) saw:

| Answer | Body | Did the handler run? |
|---|---|---|
| 500 (`WorkerAlreadyRetired`) | `{"code":"Internal Server Error","message":"Request failed due to an internal server error"}` | No (0 of 35 traced) |
| 503 (connection aborted) | empty | Yes (9 of 9) |

The test **set-up** helpers therefore send through `sendSetup` (`e2e/support/setup-retry.ts`): one repeat, only for that exact 500 body, each one an `fhr-flake` annotation (`label=worker-retired-setup`, counted by the flake ledger). Our own 500 (`{"error":"server_error"}`), a 503 and every other answer fail at once, and the log says what the answer held: `set-up request <name> answered 503 with an empty body`, or the fixed code in it, or only its size, never the body. Assertions, the app's own requests and Playwright retry nothing. The four helpers are protected files, so they change through `docs/testing/s5-protected-amendments/amend-setup-worker-retired.mjs` (applied, approved by the qa-lead). The runtime writes the same body for any error it has no code for, so another such error after a handler had run cannot be told apart. A repeated `redeem-invite` would then fail loudly (an invite already used); a repeated `prepare-invite`, `create-upload` or `complete-upload` would pass. That is accepted for set-up only: each repeat is annotated, and the tests of those functions send their own requests, which are not wrapped.

**A 503 in set-up (31 Dec 2026).** Main run 52968993478 (job 164022595323, web-e2e shard 7) failed with `create-upload answered 503` in a seed, at the moment the first two workers of the job were retired, with `WorkerAlreadyRetired` 0. That fits the second row of the table, but the helper printed only the status, so it is **not proven** that the body was empty (the table was measured on CLI 3.7.0; CI runs 3.8.0). The helper now says it. Until a log shows an empty 503, nothing more is repeated: the function may have run, so a second `create-upload` would leave an `uploading` row and an `upload` entry that the seed has to remove (docs/team/OPEN_FOLLOWUPS.md).

A failure with `WorkerAlreadyRetired` in its log **outside set-up** is still a re-run, not a code change; the report script labels it and the flake ledger counts it (`edge-runtime-stall`).

### Sandbox mode of the CI-only shim (approved by the security-engineer, 20 Dec 2026: docs/security/reviews/infra-sandbox-mode.md)

**Rule: never save a Supabase management token, Cloudflare token, Backblaze B2 key or signing key as a network secret on the cloud sandbox environment.**
The sandbox guard checks only environment variable names. The proxy injects network secrets into requests, so they never appear in the environment, and the guard cannot see them.

`backend/supabase/scripts/ci-only/guard.sh` still accepts `CI=true` with `GITHUB_ACTIONS=true`. It now also accepts a second, explicit mode. `CI` and `GITHUB_ACTIONS` are never faked: in sandbox mode they must be **unset**.

All of these must hold. Every failure is listed and the script exits 78.

| Check | Why it is a sound signal |
| --- | --- |
| `FHR_SANDBOX_E2E=1` | Explicit opt-in: nothing happens by accident. |
| `CI` and `GITHUB_ACTIONS` both unset | A fake of one or both is refused instead of imitated. |
| Linux and uid 0 | A developer laptop is not Linux-as-root in practice; the sandbox is. |
| `IS_SANDBOX=1`, `CLAUDE_CODE_REMOTE=true`, and `/root/.ccr/ca-bundle.crt` is a root-owned regular file not writable by others | The first two are set by the sandbox runner. The file is the runner's egress CA, which only root can have put there: a variable can be typed by anyone, that file cannot be made without root. |
| No `DISPLAY`, `WAYLAND_DISPLAY`, or x11 or wayland `XDG_SESSION_TYPE` | No desktop session: not somebody's workstation. |
| No deploy, backup, store or signing credential in the environment (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_DB_POOLER_URL`, `B2_*`, `R2_*`, `CLOUDFLARE_*`, `AGE_*`, `EXPO_TOKEN`, `EAS_*`, `GOOGLE_PLAY_*`, `*KEYSTORE*`, `ANDROID_KEY*`; only names are checked, values are never read), no `*.keystore` or `*.jks` within three levels of `$HOME`, no `backend/supabase/.temp/project-ref` (project not linked to a remote) | Not a release or deploy machine. |
| `DOCKER_HOST` unset or a unix socket | `docker cp` and `docker restart` can only touch this machine's containers, not a remote daemon. |
| `FHR_SANDBOX_TMP` is an existing directory of ours with mode 700 | The PKI and the env files live in a private throw-away directory. |

After the mode check the old guards still run: the target must be the `family-health-records` Supabase CLI Auth container (label and image) and its network.

Guarantees, the same as CI:
- The shim touches only the Auth container's own root bundle and one extra container on the stack's network. No host trust store, no `/etc/hosts`.
- The CA is name-constrained to `accounts.google.com`, valid one day, `pathlen:0`, and its private key is deleted straight after signing the leaf.
- `untrust-standin.sh` removes the CA block, the name container and the PKI at the end of every run (and on `--down` after a crash). The stand-in listens only on the stack's Docker bridge gateway (for example `172.18.0.1:54990`), not on `0.0.0.0`, which is narrower than CI.
- The E2E web build never goes to `apps/web/dist` (it is built into the throw-away directory). The runner runs the positive control on it, and `check-no-standin-in-artefacts` on `apps/web/dist` at the end. The protected guard test `ops/test/STORY-085.standin-not-in-prod.test.ts` passes unchanged.

What this does not prove: a root user who sets every variable and plants the CA file can still run it. The threat modelled is a mistake (a laptop, a release machine), not an attacker who already is root in the sandbox, where the shim adds nothing.

### Readiness: what starts, and what says it is up

| Started by | What | Ready when (bound) | On timeout |
| --- | --- | --- | --- |
| `start-supabase.sh` | the stack | `supabase start` returns; `export-stack-env.sh` then reads `status` | error with `docker ps`, `ss`, port range |
| `wait-for-auth.sh` | Auth after the shim restart | `/auth/v1/health` is 200 (120 s) | error plus the last 30 Auth log lines |
| ci.yml, step "Start the CI-only stand-in" | stand-in | discovery document answers (30 s) | error plus its log |
| `serve-functions.sh` | Edge Functions | `ops-status` answers other than 000, 502, 503 or 504 (120 s), then every function answers an `OPTIONS` warm-up (30 s each) | error plus the serve log |
| `trust-standin.sh` | name container | Auth fetches `https://accounts.google.com/...` (30 s) | error plus the container log |
| `telemetry-trap.sh` | trap listener | the log says `listening` (10 s) | error |
| `test-local.sh` | stand-in, preview server, Auth, functions | `wait_http`: a bounded poll of a real endpoint | error naming the endpoint and the last HTTP code |
| `playwright.config.ts` | web server (CI) | the URL answers (`webServer.timeout` 120 s) | Playwright error |
| `run-maestro.sh` | emulator, Maestro driver, app | `sys.boot_completed`, the driver warm-up, `launchApp` in the flow | warnings, then the start-retry rule |

Polling loops sleep between polls of a real endpoint. The only fixed sleeps left are in `run-maestro.sh`: 5 s before `wait-for-device` after `adb reboot` (adb has no event for "device left"), 10 s driver settle after the reboot (the `warm_up_driver` call is the real signal and runs first), 3 s before a screenshot.

### Retries (`scripts/ci/retry.sh`): one classified retry, never for a test

`retry.sh --label <name> [--class network|registry] -- <command>` retries exactly once, after 15 s, and only when the failed command's output matches the class's transient patterns (resets, timeouts, DNS, 429 and 5xx, truncated downloads, a registry data limit). Anything else is returned at once. Each retry writes `::warning title=fhr-flake::label=... class=...` and a line to `$FHR_LEDGER_FILE`. `bash scripts/ci/test-retry.sh` is the self-test (it runs in `lint-types`).

| Dependency | Where | Handling |
| --- | --- | --- |
| npm registry (pnpm) | `.github/actions/setup`, `changes` job | `retry.sh --label pnpm-install` |
| GitHub release downloads: age, Maestro | `db`, `android` | `retry.sh`; Maestro's silent `curl --retry 3` is replaced so the retry is counted, and the SHA-256 check stays after it |
| apt (PGDG key, `apt-get update`, install) | `db` | `retry.sh` per command; an apt `403 Forbidden` or "no longer signed" is retried once, after `disable-ms-apt.sh` (next section) |
| Android SDK (`sdkmanager --install`) | `android` | `retry.sh --label sdkmanager-install` |
| Emulator and system image | `android` parts, `android-flows` | `retry.sh --label emulator-image`, before the emulator action, which then finds them installed (29 Dec 2026: the action has no second try, and a damaged image, "Error reading Zip content", failed the part `check-notices` of nightly run 52430362071 before any flow started) |
| Gradle and Maven dependencies | `android` | `retry.sh --label gradle-build`; only network patterns match, a compile error is never retried |
| Playwright browser download | `web-e2e` shards | cache first; on a miss `retry.sh --label playwright-install`; on a hit `retry.sh --label playwright-install-deps` |
| ECR and Docker Hub image pulls | `start-supabase.sh` | already: one retry for a port bind, two with backoff for the registry data limit; counted by their warning titles |
| GitHub-hosted actions (`checkout`, `setup-*`, cache), `supabase/setup-cli`, what the emulator-runner itself still downloads (platform and build tools) | all | not ours to wrap; GitHub's re-run is the remedy. The AVD, pnpm and Supabase image caches keep most runs off the network |

### Microsoft apt source (20 Dec 2026, PR #28)

The `ubuntu-26.04` runner image preinstalls an apt source for `packages.microsoft.com`. It now answers `403 Forbidden` and "is no longer signed", so `apt-get update` exits 100, which also breaks `playwright install --with-deps` (web-e2e shard 5/5, job 156347270776). Nothing here uses that source. `scripts/ci/disable-ms-apt.sh` removes every file under `/etc/apt/sources.list.d/` that mentions `packages.microsoft.com` (found with `grep -rlF`; I could not read the runner-images repository to confirm the file name, so none is assumed). It is idempotent, does nothing outside GitHub Actions, and runs as the first step of `.github/actions/setup` (so every job that uses it, before any apt call) and before `apt-get update` in `backup.yml` and `restore-test.yml`, which do not use that action (their sparse checkout lists `scripts/ci`; `ops/test/STORY-098.sparse-checkout.test.ts` fails if any workflow runs a file it does not check out). `retry.sh` also treats an apt `403 Forbidden` or "no longer signed" as retryable once, and runs the script before the retry.

### Timeouts (measured on 17 runs of PR #13 and main, 20 Dec 2026, `gh api`; limit about 3 times the slowest run)

| Job | Median / p90 / max, min | Limit, min | Note |
| --- | --- | --- | --- |
| changes | 0.4 / 0.4 / 0.4 | 5 | |
| lint-types | 0.6 / 0.6 / 0.7 | 6 | was 10 |
| unit | 0.4 / 0.5 / 0.6 | 6 | was 10 |
| golden | 0.3 / 0.5 / 0.5 | 6 | was 10 |
| security | 1.5 / 1.7 / 2.0 | 8 | was 15 |
| db | 2.4 / 3.3 / 3.6 | 12 | was 15 |
| functions | 2.5 / 3.6 / 3.8 | 12 | was 15 |
| supabase-images | 0.2 / 2.5 / 2.5 | 15 | cold pull plus two backoffs (60 s, 180 s) |
| web-e2e shard | 6.6 / 7.7 / 8.1 | 20 | per shard |
| web-e2e (gate) | | 5 | |
| android, pull request | 17.5 / 23.6 / 24.6 (all events) | 30 | |
| android, nightly or `full-android` | | 75 | |
| fail-fast | 17.8 / 20.1 / 20.1 | 80 | was 30: a `full-android` PR runs about 50 min, so the watcher would have timed out and turned red |
| branch-ledger, flake-ledger, report-failure | | 5 | |

Steps are bounded too: Start local Supabase 10 (max seen 3.0), Playwright shard 12 (max 5.0), Contract tests backend 8 and ops 6, serve functions 4, shim 4, Auth wait 4, stand-in start 2, E2E web build 5, Playwright install 8,
Expo prebuild 8, Maestro install 5, Android SDK 10, Gradle 20 (max 13.3), emulator English flows 15 on a PR and 45 on the nightly set (max seen 15.0 on a PR run: that step is at its limit, watch it), pseudo-locale boot 6, AVD creation 8.
Not verified: the lower job limits have not yet run in CI; if a cold-cache run trips one, raise it and record the measured time here.

### Flake ledger (nightly)

The `flake-ledger` job (schedule only; `contents`, `actions` and `checks: read`) reads the last 24 hours of `ci` runs and writes to the job summary: the retries that were absorbed, by label (from `fhr-flake` annotations and the three named supabase and Maestro warnings), and the failed jobs whose failure annotations match an infrastructure class (registry limit, port bind, network, runner lost, function cold start, stand-in or Auth start, Maestro driver, emulator boot). A failed job that matches none is listed as not classified and treated as real. Self-test: `node --test scripts/ci/flake-ledger.test.mjs`.
Cost: one call per run for its jobs (the check runs of its check suite) and one per job that has annotations, 8 in flight, because `GITHUB_TOKEN` may make 1,000 requests an hour per repository (github/docs, `data/reusables/rest-api/primary-rate-limit-github-token-in-actions.md`, read 23 Dec 2026). Measured 23 Dec 2026 from a cloud session: 273 runs, 2184 jobs, 451 requests, 27.9 s. The version before it made one call per job, one at a time, for only the first 100 runs, and was still running after 560 s here (the job limit is 5 min; it was cancelled every night on 20 to 22 Dec). The list of runs is capped by the API at 1,000; the summary then says it is incomplete. An API read that fails fails the job instead of counting zero.
A label that keeps appearing is a thing to fix, not to keep absorbing.

### Branch ledger (nightly)

The `branch-ledger` job (schedule only; `contents: read`, `pull-requests: read`, and `issues: write` for the one issue, the permission `report-failure` has) lists every branch other than the default with no open PR, every open PR with no commit for more than 2 days and every open PR older than 3 days (`scripts/ci/branch-ledger.mjs`: read-only REST calls with `GITHUB_TOKEN`, no PR number hard-coded). It writes the job summary and opens or updates one issue labelled `branch-ledger`, and closes it when the ledger is clean. Rules: `docs/team/TEAM_LEAD.md`, "Branches and PRs". Self-test: `node --test scripts/ci/branch-ledger.test.mjs`.

### Identity switching on Android (proposal for android-qa; not applied)

Web is already deterministic: the specs call the stand-in from the test process. On Android the harness switches before a flow with one synchronous host call (`set_identity`, which now fails unless the stand-in answers `{"ok":true}`) and passes `-e STANDIN_URL` to every flow. What still races is `subflows/sign-in-as.yaml`: `openLink: fhr-e2e://identity?name=${WHO}` makes the app POST to the stand-in asynchronously, and `tapOn: signin-google` can run first. Proposed replacement, which switches from the Maestro process itself (Maestro's JavaScript has an `http` object; **not verified here, there is no emulator in the sandbox**: check it on Maestro 2.14.0 first):

```yaml
# e2e/mobile/subflows/sign-in-as.yaml: replace the openLink step with
- runScript:
    file: set-identity.js
    env:
      WHO: ${WHO}
      STANDIN_URL: ${STANDIN_URL}
```
```js
// e2e/mobile/subflows/set-identity.js
const r = http.post(STANDIN_URL + '/__identity', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: WHO }) })
if (!r.ok) throw new Error('stand-in refused the identity switch: HTTP ' + r.status)
```
The identity is then set before the tap, with no app link and no race. `fhr-e2e://identity` stays for the STORY-085 flow that tests the link handler itself.

## Reserved ports (devops-release, 20 Dec 2026)

**Failure:** main run 50624072894, `web-e2e (shard 1/5)`: `check-ports.sh` found `ESTAB [::ffff:10.1.0.134]:54320 -> 140.82.112.21:443 users:(("Runner.Worker",...))` still there after 60 s. The runner's own HTTPS connection to GitHub had been given 54320, one of the stack's ports, as its source port (Linux picks source ports from 32768-60999, `net.ipv4.ip_local_port_range`, and every stack port lies in that range).

**Does such a connection block the stack? Yes.** I tested it here (kernel 6.18): a client socket that connected without binding got source port 47156; `bind()` of a listener on that port failed with `[Errno 98] Address already in use` on `0.0.0.0` and on `127.0.0.1`, although the listener set `SO_REUSEADDR` (Docker does too). So the check must not ignore it.

**Fix chosen: reserve the ports, first thing in the job** (not moving the stack's ports, which would change `config.toml` and every script, doc and test that names them).
- `ci.yml` env `FHR_RESERVED_PORTS` (`4173,8083,19000,54320-54329,54399,54990-54991`) is the one list. The first step of `db`, `functions`, `web-e2e-shard` and `android`, before checkout, runs `sudo -n sysctl -w "net.ipv4.ip_local_reserved_ports=${FHR_RESERVED_PORTS}"`. After that no `connect()` can be given one of these ports; explicit `bind()` is unchanged. Kernel documentation: "These ports will not be used by automatic port assignments (e.g. when calling connect() or bind() with port number 0). Explicit port allocation behavior is unchanged", and writing the file replaces the previous list (https://github.com/torvalds/linux/blob/master/Documentation/networking/ip-sysctl.rst, `ip_local_reserved_ports`, read 20 Dec 2026; the rendered page docs.kernel.org was not reachable from my sandbox). The syntax was accepted by the sandbox kernel and read back.
- `scripts/ci/reserved-ports.test.mjs` (run in the `changes` job) fails if that list does not cover every port in `check-ports.sh`, or if a job that runs `start-supabase.sh` does not reserve before checkout. `check-ports.sh` now writes the same list (`FHR_RESERVED_PORTS`) instead of its own shorter one, so it cannot shrink the reservation.
- **What the reservation cannot do:** a connection opened before the step (the runner's own, from job setup) keeps its port. That window is short and the chance is small (a few connections against 28,000 ports), but it is not zero, so this is not "impossible" in the strict sense. For that case `check-ports.sh`, after its 60 s wait, closes the one socket if its owner is `Runner.Worker`, `Runner.Listener` or `provisioner` (`ss -K`, needs `CONFIG_INET_DIAG_DESTROY` and root); the runner reconnects on another port. **Not tested on a runner**: if the kernel refuses, the job fails with the same error as before. The only way to make it impossible is to move the stack's ports out of 32768-60999 (for example 61000-65535); say so if you want that PR.

## S3 stand-in: MinIO (devops-release, 20 Dec 2026; for STORY-063 signed links and STORY-099 routing between R2 and B2)

The storage tests (S4-7, contract in `docs/testing/SLICE4B_ACCEPTANCE.md`) need an S3-compatible server behind both providers. CI and the local loop start one MinIO with two buckets. `scripts/ci/minio.sh` does it; the `functions` job calls it, and `pnpm test:local int` calls the same script.

### Commands
```
bash scripts/ci/minio.sh start --functions-env <file> --test-env <file>   # needs the Supabase stack up; prints the endpoint
bash scripts/ci/minio.sh stop                                              # removes the container and its data volume
bash scripts/ci/minio.sh seed <tar> | load <tar>                           # the CI image cache
pnpm test:local int                                                        # starts and stops it with the rest (and --keep leaves it up; --down stops it)
node scripts/ci/s3-sigv4.mjs presign PUT|GET <endpoint> <bucket> <key> [seconds]   # a presigned URL by hand (S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY from the env)
```

### What it starts
- **Image:** `scripts/ci/minio-image.txt`, pinned by digest: `bitnamilegacy/minio:2025.7.23-debian-12-r5@sha256:6dabb4a2...`. **Not the official image:** `minio/minio` is gone from Docker Hub (`GET hub.docker.com/v2/repositories/minio/minio/` answers 404, checked 20 Dec 2026), and the upstream README now says "THIS REPOSITORY IS NO LONGER MAINTAINED" and that the community edition is source-only (https://raw.githubusercontent.com/minio/minio/master/README.md, read 20 Dec 2026). The official registry for legacy images, `quay.io`, is not reachable from the cloud sandbox (proxy answers 403), so I could not verify a digest there. The digest above was read from Docker Hub's registry API today (`GET https://registry-1.docker.io/v2/bitnamilegacy/minio/manifests/2025.7.23-debian-12-r5`, header `docker-content-digest`, manifest list) and is the same image `ops/test/run-local-pipeline.sh` already pins; change both together. It is a frozen, unpatched build used only as a throw-away test server on a bridge address with random keys. A replacement (Garage, SeaweedFS, RustFS) is a decision for the team lead.
- **Network:** published on the Supabase Docker network's gateway address (for example `172.18.0.1:54991`), not on `0.0.0.0` and not on a public interface. `127.0.0.1` is wrong for this purpose: in the edge runtime container it is the container itself, and a presigned URL names the host it was signed for, so the runner's tests and the functions must use one address. Checked here: the gateway answers from the host and from a container on the Supabase network; `127.0.0.1:54991` from that container is refused.
- **Credentials:** `MINIO_ROOT_USER` (`fhr` plus 12 hex) and `MINIO_ROOT_PASSWORD` (32 hex) are random per run, masked in the log, written only to a mode-600 file outside the repository (`$RUNNER_TEMP/minio-functions.env`) that `serve-functions.sh` appends to the functions env file (`MINIO_ENV_FILE`). The test process gets no key.
- **Buckets:** `fhr-test-r2-docs` (stands for R2) and `fhr-test-b2-docs` (B2 `documents-overflow`), created by `s3-sigv4.mjs create-bucket` (a 90-line SigV4 signer; no `mc` image). Private: the script fails if an anonymous GET of a bucket or an object does not answer 403. The data volume is anonymous and is removed with the container.
- **Readiness:** the Bitnami entrypoint starts MinIO in the background for its own setup and stops it about 5 s later; the script waits for the log line `** Starting MinIO **` and then for `/minio/health/live`, bound 60 s. About 8 s in total on a warm image.
- **Cache and pulls:** `.github/actions/minio-image` restores a tarball (key `minio-image-v1-<hash of minio-image.txt>`); on a miss it pulls through `scripts/ci/retry.sh --class registry` and saves the cache (`actions/cache/restore` and `save`, the SHAs the Supabase image cache uses). Any failure there is a warning only: `minio.sh start` pulls for itself.
- **Telemetry:** none, and I checked the source (https://raw.githubusercontent.com/minio/minio/master, `cmd/common-main.go`, `cmd/server-main.go`, `internal/config/callhome/callhome.go`, `internal/config/constants.go`, read 20 Dec 2026). The server checks for updates against `dl.min.io` at start unless `MINIO_UPDATE=off`; call-home is off by default (`enable` default `off`, needs a SUBNET registration) and is set off explicitly with `MINIO_CALLHOME_ENABLE=off`; `MINIO_BROWSER=off` serves no console. All three are set. Observed here: the container had no established outbound TCP connection after start and the log shows no outbound request. The CLI telemetry trap does not cover this container (it only redirects names on the runner).
- **Presign check (here, real MinIO, 20 Dec 2026):** a presigned PUT answered 200, a presigned GET returned the bytes, the same URL with the other bucket's name 403, an anonymous GET 403, and the GET URL after its 3-second expiry 403.

### Names the functions and tests use
The functions read these from their env file (`minio.sh --functions-env`). The names are the nine ADR-004 secrets plus `R2_ROUTING_THRESHOLD_BYTES`, `SIGNED_URL_TTL_SECONDS` and the two CI-only overrides `R2_S3_ENDPOINT` (replaces the host derived from `R2_ACCOUNT_ID`) and `R2_REGION`, as the backend's `docs/adr/ADR-004-addendum-slice4-storage.md` and `_shared/s3.ts` on `origin/feat/s4-7-storage-links-be` @ 7e5b229 define them (checked against that branch). Links are path-style (`http://host:port/<bucket>/<key>`).

| Name | Value in CI and the local loop | Who reads it |
| --- | --- | --- |
| `R2_ACCOUNT_ID` | `minio-local` (unused when `R2_S3_ENDPOINT` is set) | functions |
| `R2_S3_ENDPOINT` | `http://<gateway>:54991` | functions |
| `R2_REGION` | `us-east-1` (MinIO accepts any region while none is configured) | functions |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | the random MinIO user and password | functions |
| `R2_BUCKET` | `fhr-test-r2-docs` | functions and tests |
| `B2_S3_ENDPOINT`, `B2_REGION` | `http://<gateway>:54991`, `us-east-1` | functions |
| `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY` | the same random user and password | functions |
| `B2_DOCS_BUCKET` | `fhr-test-b2-docs` | functions and tests |
| `R2_ROUTING_THRESHOLD_BYTES` | `5000000` (any value works for the tests; override with `FHR_R2_ROUTING_THRESHOLD_BYTES`) | functions and tests |
| `SIGNED_URL_TTL_SECONDS` | `3` | functions and tests |
| `FUNCTIONS_LOG_FILE` | `$RUNNER_TEMP/functions-serve.log` (CI), `/tmp/fhr-local-<uid>/logs/functions-serve.log` (local) | tests |

The test process gets `R2_BUCKET`, `B2_DOCS_BUCKET`, `R2_ROUTING_THRESHOLD_BYTES`, `SIGNED_URL_TTL_SECONDS` (`$RUNNER_TEMP/minio-test.env` into `GITHUB_ENV`; sourced by `test-local.sh`) and `FUNCTIONS_LOG_FILE` (`serve-functions.sh` also writes it to `GITHUB_ENV`). MinIO's keys never appear in `.github` secrets: the repository holds none for this.

### Where it sits in the `functions` job
After the stand-in and trust shim, before the throwaway job secrets and `serve-functions.sh`, so the Supabase network exists and the functions start with the S3 settings. A failed job prints the last 40 lines of the MinIO log. Cost: about 8 s on a warm image plus the image pull on a cold cache (not yet measured on a runner).

### Not verified
- The CI wiring has not run on a runner (no PR yet). The script was run against the real image here with the host on `127.0.0.1` and with the Supabase network's gateway; `pnpm test:local int` end to end was not run, because another session's stack was up and the loop's lock is shared.
- Whether the backend's presigner works against MinIO (path-style, region, `X-Amz-Expires` of 3 s) is for the S4-7 tests to show.

### web-e2e: MinIO and storage origins (devops-release, 20 Dec 2026; for STORY-087, the owner export)

Specs that export or upload need `record_export`, `sign-export` and real object storage, so every `web-e2e` shard now starts the same S3 stand-in as the `functions` job (`.github/actions/minio-image`, then `scripts/ci/minio.sh start`), and `supabase functions serve` gets `MINIO_ENV_FILE` (the R2 and B2 endpoints, keys and buckets). Chosen over a dedicated shard because Playwright's `--shard` splits by test and cannot pin one spec file to a shard without another config; the cost is the image restore from cache plus the MinIO start (a few seconds on a cache hit; the first run after a digest change pulls it once), per shard.

MinIO listens on the Supabase network's Docker bridge gateway, not on `127.0.0.1`: the edge runtime container signs links for the host it can reach, and the browser then fetches that exact origin. The page's CSP (`connect-src`) must allow that origin, so the step writes `VITE_STORAGE_ORIGINS=http://<gateway>:54991` to `GITHUB_ENV` and the E2E web build reads it. Do not hard-code `http://127.0.0.1:54991` in the build step (it is not where the signed links point); `scripts/ci/test-local.sh` does the same with the worktree's gateway and `MINIO_PORT`. On failure the job prints the last 40 lines of the MinIO log.

### Gradle dependency audit (devops-release, 20 and 21 Dec 2026)

`pnpm audit --prod` does not see Android libraries. The `android` job runs `scripts/ci/gradle-audit.sh` right after the release build (every PR that touches Android, `main`, nightly). Two scopes:

| Scope | What | Result of a known vulnerability |
| --- | --- | --- |
| **shipped** | `releaseRuntimeClasspath` of every Gradle project of the generated app: `:app` and the native modules (expo, react-native-*, `fhr-*`, and from #74 pdfiumandroid). This is what the release APK contains. | **fails the job** |
| **build-time** | the `buildscript` classpath of every project: the Android Gradle plugin, the Kotlin Gradle plugin, the Expo and React Native Gradle plugins and their libraries (Bouncy Castle and jose4j for signing, JDOM, commons-lang3, a build-tool guava). | **warning** (`::warning` annotation and a table in the job summary), listed below; does not fail |

Why build-time findings do not fail the build: that code runs on the CI runner while Gradle builds the APK. It is not packaged into the APK and does not run on a phone, and none of the advisories is reachable from an untrusted input there (the build reads only this repository and Maven Central). Moving a library from build-time to shipped changes that, so the classification is by classpath, not by judgment per advisory. The remedy for a build-time finding is a plugin or Gradle upgrade when one exists (`expo` and React Native pin them), so the list is tracked, not silenced.

- **How:** the Android project is generated by `expo prebuild`, so no lockfile is committed and none is needed: `scripts/ci/gradle-resolved-deps.init.gradle` registers `fhrResolvedDeps` in every project, which resolves that project's own `releaseRuntimeClasspath` (the name is `<variant>RuntimeClasspath`; the real Gradle output of run 156446121774 lists `:app:releaseRuntimeClasspath` and the same for every module) and its `buildscript` `classpath`, into `shipped/` and `build/` part files. The script merges them into one `gradle.lockfile`-format file per scope. The first version resolved all projects from the root project and Gradle 9.4.1 refused (`IllegalResolutionException`: a configuration may only be resolved from its own project), so the shipped classpath was not audited at all; now each project resolves itself. A project without `releaseRuntimeClasspath` (the root project) is logged and skipped; a build-time classpath that cannot be resolved is logged as not audited; the job fails when the shipped scope has no `:app` part or 20 modules or fewer (an audit of nothing). Limits: only Maven coordinates; native libraries inside AARs and code built from source are not covered; the plugins' own included build (`@react-native/gradle-plugin`) is not a project of the build and is only seen through what it adds to a classpath. **#74 needs no lockfile.**
- **Tool:** osv-scanner v2.8.0 `osv-scanner_linux_amd64` from https://github.com/google/osv-scanner/releases/tag/v2.8.0 (Apache-2.0: the repository's LICENSE is the Apache License 2.0; built 17 Dec 2026, commit `5c1b03d`, which is also the commit of the tag, `git ls-remote`). SHA-256 `8ef2f864...8494` is pinned in the script and was checked on 20 Dec 2026 against the release's `osv-scanner_SHA256SUMS` and against the downloaded binary. Free, no account or key. Updating = a new version and SHA-256 together, in a PR.
- **Data sent:** package names and versions to `api.osv.dev` (public; no health data is in a build). `OSV_SCANNER_OFFLINE=1` uses the downloaded Maven database from `osv-vulnerabilities.storage.googleapis.com` (what I used to test here, because the sandbox does not allow `api.osv.dev`).
- **Allow-list:** `scripts/ci/osv-scanner.toml`, empty, applies to both scopes. An entry needs an id, a reason and an `ignoreUntil` date (the entry expires and the check fails again; our rule, not enforced by the tool: at most 90 days ahead), and the security-engineer reviews the PR.
- **Proof (probe project with `:app` and `:lib`, a `releaseRuntimeClasspath` in each and a log4j-core 2.17.1 build-script classpath; not the app, which needs prebuild and the SDK):** cross-project resolution worked; the build-time scope printed 5 findings and the `::warning`, exit 0; the shipped scope found jdom2 2.0.6 (from `:lib`, GHSA-2363-cqg2-863c, CVSS 7.5) and exited 1; guava 33.7.2-android in `:app` was clean. An earlier probe confirmed that an allow-list entry filters an id.
- **Shipped guava:** the first CI run (156446121774) never resolved the shipped classpath (the bug above), so the guava it reported, 33.3.1-jre, is a build-time library and `main`'s shipped guava version is not known from that run. #74 forces 33.7.2-android, the fixed version of GHSA-xxph-c9ww-hj94 (CVSS 8.2, listed on 20 Dec 2026 against 33.6.0-android). The next CI run of this PR prints the shipped module list size; check guava there.

#### Build-time findings, tracked (run 156446121774, 20 Dec 2026; shipped scope not yet audited then)

| Library | Version | Fixed in | Advisories (CVSS) | Likely owner of the upgrade |
| --- | --- | --- | --- | --- |
| `org.bouncycastle:bcprov-jdk18on` | 1.79 | 1.80.2 to 1.85 | GHSA-574f-3g2m-x479 (9.3), GHSA-9pwp-9qqc-pr26 (9.3), GHSA-p93r-85wp-75v3 (8.9), GHSA-qp49-qgx5-5m26 (8.7), GHSA-c3fc-8qff-9hwx (6.5) | Android Gradle plugin |
| `org.bouncycastle:bcpkix-jdk18on` | 1.79 | 1.84 | GHSA-wg6q-6289-32hp (6.3) | Android Gradle plugin |
| `com.google.guava:guava` | 33.3.1-jre | 33.7.2-android (its fixed line) | GHSA-xxph-c9ww-hj94 (8.2) | a Gradle plugin; the `-jre` flavour is JVM-only |
| `org.bitbucket.b_c:jose4j` | 0.9.5 | 0.9.6 | GHSA-3677-xxcr-wjqv (7.5) | Android Gradle plugin |
| `org.jdom:jdom2` | 2.0.6 | 2.0.6.1 | GHSA-2363-cqg2-863c (7.5) | Android Gradle plugin |
| `org.apache.commons:commons-lang3` | 3.16.0 | 3.18.0 | GHSA-j288-q9x7-2f5v (6.5) | a Gradle plugin |
| `org.jetbrains.kotlin:kotlin-gradle-plugin` | 2.2.10 | 2.4.20-Beta1 | GHSA-r937-wjx7-w2jp (6.7) | Expo SDK pin |

The "owner" column is my reading of where such libraries usually come from, not checked per dependency path. Update this table when the warning list changes.

## Gradle dependency pins (21 Dec 2026)
The Gradle dependency audit (#75) found three known vulnerabilities in the `releaseRuntimeClasspath` the APK ships. They are fixed by forcing a fixed version for every project and configuration of the generated Android project, through
`apps/mobile/plugins/with-gradle-dependency-pins.ts` (a config plugin that appends a `resolutionStrategy` to `app/build.gradle`; the project is generated by prebuild, so a hand edit would be lost). No audit allow-list entry is used.

| Module | Was | Pinned | Advisory | Why this version |
| --- | --- | --- | --- | --- |
| `com.google.code.gson:gson` | 2.8.6 | 2.8.9 | GHSA-4jrv-ppp4-jm57 (CVSS 7.7) | The smallest fixed version; a patch release of the same line. Which dependency brings 2.8.6 was not found (it is not in React Native's or Expo's Gradle files in `node_modules`); the pin applies whoever asks for it. |
| `com.squareup.okio:okio` | 2.9.0 | 3.4.0 | GHSA-w33c-445m-f8w7 (CVSS 5.9) | The only fixed version: the last 2.x, 2.10.0, is below the fix. React Native 0.88.2 pins okio 2.9.0 and okhttp 4.9.2 itself (`node_modules/react-native/gradle/libs.versions.toml`). Okio 3 keeps the JVM package and API of 2.x. |
| `commons-io:commons-io` | 1.4 | 2.22.0 | GHSA-gwrp-pvrq-jmwv (CVSS 4.8), then GHSA-78wr-2p64-hpwj (CVSS 8.7, fixed in 2.14.0) | First pinned to 2.7, the smallest fix of the first advisory; the audit then flagged 2.7 itself, so the pin is the latest 2.x on Maven Central (2.22.0, `maven-metadata.xml` and `.pom` read 21 Dec 2026), the version with the fewest known findings. Which dependency brings 1.4 was not found. A jump of one major version of a 2009 library: its users could call a method removed in 2.x, and 2.22.0 may need newer Java APIs than the old caller expects (UNVERIFIED until CI).

Versions exist on Maven Central (`maven-metadata.xml` and the `.pom` of each, read 21 Dec 2026; okio 3.4.0 resolves to `okio-jvm` 3.4.0 through its Gradle module file). **UNVERIFIED until CI runs the build, the audit and the app:** that okhttp 4.9.2 and Fresco run on okio 3.4.0, and that whatever uses commons-io 1.4 and gson 2.8.6 works on 2.7 and 2.8.9. The first CI run is the test; if one pin breaks the build or a flow, say which and the pin is reviewed, not silenced.
A pin is removed when the module that brings the old version has moved past it and the audit stays clean without it. A pin for guava 33.7.2-android lives in `apps/mobile/plugins/with-pdfium-packaging.ts` on the S5-A5 branch and moves into this plugin when both are on main.

### Expo-pinned packages, Maven Central 429, and the local function cache (devops-release, 21 Dec 2026)

**Expo-pinned packages.** Expo SDK 58 lists the versions it was tested with in `node_modules/expo/bundledNativeModules.json`; `@react-native-community/netinfo` is exactly `12.0.1` there, and most `expo-*`, `react-native-screens` and `react-native-safe-area-context` are `~x.y.z`. Dependabot PR #78 wanted netinfo 12.1.2, which builds and passes the unit tests and was not caught. `scripts/ci/check-expo-pins.mjs` (step "Expo-pinned packages match the Expo SDK" in `lint-types`, offline, no `expo install --check`) fails when a dependency of `apps/mobile` named in that file is not accepted by Expo's version (exact must match; `~` accepts later patches; `^` later minors), with an `::error` naming the package. Self-test: `scripts/ci/check-expo-pins.test.mjs`. Dependabot now ignores netinfo and `react-native-svg` entirely (28 Dec 2026: PR #189 wanted svg 15.16.2, Expo SDK 58 bundles 15.16.0; `lint-types` and `STORY-026.chart-dependency` stopped it) and minor and major bumps of `expo*`, `react-native-screens` and `react-native-safe-area-context` (`.github/dependabot.yml`); an Expo SDK upgrade moves them (`npx expo install --fix` after the SDK bump), and then the check shows what is left. Dependabot also ignores `supabase`, the CLI: its version stands in `ci.yml`, `android-flows.yml`, `deploy-backend.yml` and `backend/supabase/package.json`, and Dependabot (PR #191) moves only the last. Move all four together, as a change of its own.

**CLI 3.8.0 (31 Dec 2026;** release notes https://github.com/supabase/cli/releases/tag/v3.8.0 and PRs [8264](https://github.com/supabase/cli/pull/8264) and [8261](https://github.com/supabase/cli/pull/8261), read 31 Dec 2026**).** `functions deploy` now uploads only files inside the source root, which is the git root, so our `_shared` files still go up. Checked with both versions against a stand-in API on 127.0.0.1 (made-up project and token, the deploy command of `deploy-backend.yml`): the same 34 function uploads with the same files. 3.7.0 could skip a revert after a deploy of several functions and leave the wrong code live (8261); 3.8.0 fixes that. The local stack moves with the CLI: Postgres 17.12.0.012, GoTrue 2.200.0, storage-api 1.112.34, edge-runtime 1.83.0. Statements elsewhere in this file that name the 3.7.0 source were read in that version. `scripts/ci/supabase-cli-version.test.mjs` fails when the four places differ. A local stack kept from before needs `pnpm test:local <part> --fresh-stack` once: it is reused without a look at the image versions.

**After an update of `@supabase/supabase-js` or another runtime dependency** (Dependabot does neither): set the same version in the `npm:` import of `backend/supabase/functions/_shared/http.ts`, and run `node ops/gen-licences.ts` so the licence lists in the apps name the version that ships.

**Maven Central 429 (android job).** There is no committed Gradle lockfile (the Android project is generated by prebuild), so a cache "keyed on the lockfiles" has no key; the `setup-gradle` cache already exists and a new dependency (for example pdfiumandroid in #74) is always a miss on a PR. The smaller correct change is a longer retry: the Gradle build gets `-Dorg.gradle.internal.repository.max.tentatives=6 -Dorg.gradle.internal.repository.initial.backoff=2000`, and `retry.sh --delay 60` for the second attempt (it already matched `Received status code 429`). Those two properties are not in the Gradle user guide; I found them in the Gradle 8.14.3 jar (`gradle-dependency-management`) and measured them there against a local server that always answers 429: default 3 requests for one artifact, with the two properties set to 4 and 1000 it made 4 requests and waited longer. CI uses Gradle 9.4.1, where I could not check that the properties still exist; if not, they are ignored and the 60 s `retry.sh` delay still applies. Watch the `fhr-flake` ledger for `gradle-build` after this lands.

**Local function cache (sandbox only, CI unchanged).** `scripts/ci/test-local.sh` fills the edge-runtime container's Deno cache volume through the sandbox proxy CA, because the container cannot trust that CA. It decided "already warm" from a marker file in the worktree's state folder, but `supabase stop --no-backup` (the database reset of `--fresh-stack` and of the migration reset) deletes the volume and `supabase start` creates an empty one with the same name, so the marker stayed and `pnpm test:local web` failed with `invalid peer certificate: UnknownIssuer` for `registry.npmjs.org/@supabase%2fsupabase-js` (`/tmp/fhr-local-0/195426c6/logs/serve.log`; there `warm.done` was from 01:26 and the volume from 05:47 with an empty `npm` folder). Now "warm" means the volume itself holds every npm package that the functions name, in the version they name (since 29 Dec 2026: a volume with 2.120.1 was called warm while the functions asked for 2.121.0); no marker file. Nothing here runs in CI (it needs `/root/.ccr/ca-bundle.crt`).

### Protected list: one file per story (devops-release, 21 Dec 2026)

Every story branch appended to one file, so any two branches conflicted on it. The protected set is now the union of the old list (frozen: no new entries) and every `*.txt` file in the `.d` directory next to it, one file per story, same line format (`#` comments and blank lines allowed). A path may appear in more than one file; it counts once. The rule lives in one module, `scripts/ci/protected-list.mjs`, read by `check-repo-hygiene.mjs` (every listed path must exist and be tracked) and `changes.mjs` (a listed file, or any change under the `.d` directory, runs all 8 jobs); the PreToolUse hook has its own copy of the same rule. Self-test: `scripts/ci/protected-list.test.mjs` (a `.d` entry is protected, a missing file listed there fails hygiene, a duplicate across files is allowed), plus the new row in `changes.test.mjs`.

### Playwright browser cache (devops-release, 21 Dec 2026)

"Install Playwright browsers" in `web-e2e` timed out at its 8 minute limit three times on 21 Dec 2026 (latest: PR #94, shard 4/5, 17:07 UTC), waiting on the browser download. The cache already there was keyed on `hashFiles('pnpm-lock.yaml')`, so any PR that touched the lockfile started cold, and the install step ran in full on every run anyway. Now:

- `Playwright version from the lockfile` reads the resolved `@playwright/test` version from `pnpm-lock.yaml` (and fails if it cannot parse one), `actions/cache` (same pinned SHA as the other cache steps) restores `~/.cache/ms-playwright` under `playwright-<os>-<version>-chromium-firefox-webkit`. The browser revisions depend on the Playwright version only, so the key moves exactly when the browsers must.
- **Hit:** only `playwright install-deps chromium firefox webkit` runs (the system libraries, which are not in the cache), through `retry.sh --label playwright-install-deps`. **Miss:** the full `playwright install --with-deps chromium firefox webkit`, as before, through `retry.sh --label playwright-install`; the post-step saves the cache when the job succeeds.
- Source: the Playwright CI docs, "Caching browsers" (https://playwright.dev/docs/ci#caching-browsers; read from `docs/src/ci.md` of the `microsoft/playwright` repository at its main branch of 21 Dec 2026, because `playwright.dev` is not reachable from the sandbox). They advise against caching, since restoring can take as long as downloading, and say that if you do, you cache the browser directories against the Playwright version and still install the OS dependencies. Here the download is what fails, so the cache is worth it; compare the "playwright install" mark in the job timings (`timing.sh`) before and after, and remove the cache if the restore is not faster.
- Not changed: the install step's 8 minute timeout and the single retry. A miss on a cold cache can still time out; re-running the job then fills the cache for the next run.

### Dependency overrides and audit follow-ups (devops-release, 21 Dec 2026)

`pnpm audit --audit-level high --prod` (the `security` job) must pass. The overrides in `pnpm-workspace.yaml` that exist only for it, with the reason and when to remove each:

| Override | Advisory | Why | Remove when |
| --- | --- | --- | --- |
| `'@expo/fingerprint>minimatch': 11.0.25` | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (moderate, fixed in 11.0.1 and 11.0.8); since 31 Dec 2026 also GHSA-p9q2-3w37-w9wr and GHSA-69rp-mmxg-f33g (moderate, fixed in 11.0.25) | `@expo/fingerprint` 0.22.0 asks for minimatch `^10.2.6`, which has no fix | an `@expo/fingerprint` in the Expo SDK depends on minimatch `>=11.0.25` |
| `'simple-plist>plist': 5.2.2` | GHSA-rwwr-mcmf-whxp (high; plist `<5.0.1`, binary plist parser recursion; published 6 Nov 2026 in the GitHub advisory database, https://github.com/advisories/GHSA-rwwr-mcmf-whxp, read 21 Dec 2026; `pnpm audit` first reported it on 21 Dec and then failed every PR's `security` job) | plist 3.1.1 comes only through `expo > @expo/config-plugins > xcode > simple-plist`, which asks for `^3.0.5`; 5.2.2 is the newest 5.x, the smallest step past the fix | `simple-plist` or `xcode` releases a version that depends on plist `>=5.0.1` and Expo SDK takes it |

plist 5 is ESM-only and `simple-plist` 1.3.1 `require`s it (it calls `plist.parse` and `plist.build`, and `xcode` calls `simple-plist.readFileSync`); Node 22.12 and later load ESM with `require`, and the repository runs Node 26. Checked on 21 Dec 2026 with the real packages: a `simple-plist` XML and binary round trip returns the same object, `xcode` loads, `pnpm --filter @fhr/mobile run check:ios-prebuild` (which runs the iOS prebuild that uses them, in `lint-types`) and the Android prebuild finish. These packages run only in `expo prebuild`, never in the app.

**Follow-up, not fixed:** `react-native-svg` (PR #106) brings `css-what` 6.2.2, with three moderate advisories (GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff, patched in 8.1.0). They do not fail the audit (high and above only). No override: `css-what` 8 is ESM-only and `css-select` 5 loads it with `require`, with no tested path for React Native's bundler. The affected code is the SVG-with-CSS parser (`SvgCss`, `SvgCssUri`, `SvgXml` style handling); the app's own charts do not feed it external SVG or CSS. Revisit when `react-native-svg` moves to a `css-select` that takes css-what 8.

**Limits (23 Dec 2026).** A8 needs about 23 min and A9 about 12 min (estimates; no complete run yet), and A8 starts 26 min into the flows step. The flows step therefore has 100 min on a PR (130 nightly), the job 125 (155), and the A8 driver 2400 s. This is a stopgap: the flows should be split over parallel jobs.

Added 23 Dec 2026. `s5a8_checks` (`scripts/ci/s5a8-checks.sh`, sourced by `run-maestro.sh`, run right after `s5a7_checks`) runs the protected driver `e2e/mobile/STORY-011-suggestions.sh` (STORY-008 document type and the STORY-011 flows: cancel, confirm, date error, name banner and change, empty, offline, font scale 1.3 and 2.0, Calm, photo) through the same `adb` and `maestro` shims as the A7 step, under `a7_run` with a limit of `A8_SCRIPT_TIMEOUT` (default 1500 s). It adds about 10 flows of 30 to 60 s to the step that has a 40-minute limit: watch the step time.

## Why the emulator boots cold (devops-release, 23 Dec 2026)

Flows failed within seconds with `device offline`, gRPC `UNAVAILABLE` or Maestro's "Unknown error", and the app never started. The host's adb server logged `emulator-5554: connection terminated: read failed` (the guest's adbd: `write failed`); the link came back about 1 s later.

Measured on the CI runner (run 51297134732, one Maestro flow after each boot, emulator 37.3.10, platform-tools 37.0.3, Maestro 2.14.0, API 36 `google_apis`):

| Boot | Boots | Boots with a dropped link |
|---|---|---|
| snapshot load | 55 | 22 |
| snapshot load, flow started 60 s later | 54 | 4 |
| cold (`-no-snapshot-load`) | 53 | 0 |

Without Maestro (run 51286124667) there was no drop in 26 snapshot boots that only installed the APK. So waiting is not a fix, and every boot that runs tests is a cold one (`EMULATOR_BOOT_OPTIONS` in `ci.yml` and `android-flows.yml`; `scripts/ci/emulator-cold-boot.test.mjs`). Cost: about 22 s per boot (median from launch to boot completed: 26.4 s cold, 4.4 s from the snapshot).

`-read-only` belongs to it. Without a snapshot load the disk keeps what the previous boot wrote: a marker file, a setting and the `en-XA` locale were all still there on the next cold boot, and gone on the next cold boot with `-read-only` (run 51317129948). Each boot therefore starts from the AVD as it was created, as before. The measurement above was made without `-read-only`.

**Not known:** why the guest's write fails after a snapshot restore. The drop on PR #147 (job 158454914080, STORY-100 under 18, about 6.5 min after the boot) was not measured and is not proven to be the same fault. The existing restore-and-retry rules in `run-maestro.sh` stay.

A retry of STORY-100 under 18 seeds her account again first (`RETRY_SEED`): the flow deletes the account, so on PR #147 the retry could not pass.

### The AVD set-up boot (devops-release, 24 Dec 2026)
On a cache miss one boot makes the AVD. It is kept although the test boots load no snapshot: they are `-read-only`, so without it every test boot would be a factory first boot (how long that takes was not measured).

In job 159245971491 the emulator booted in 50 s, `adb emu kill` answered OK and the step then printed nothing more until its 8 min limit; no test ran. A good run of the same step (job 159245971385) goes on to "Saving snapshot 'default_boot' took 5588 ms"; the hung one never printed it. Why it hung is **not known**. The emulator action sends the kill and then waits for as long as the emulator holds its output open, so the limit is in the step's own script, `scripts/ci/avd-shutdown.sh`: `emu kill`, up to 90 s for the process to go, then a `::warning`, kill, remove the lock files and do not cache that AVD. A boot that fails never reaches the script and still fails the job.

Read 24 Dec 2026: the action's [README](https://github.com/ReactiveCircus/android-emulator-runner/blob/a421e43855164a8197daf9d8d40fe71c6996bb0d/README.md) (create step, then test steps with `-no-snapshot-save`; "Kill the Emulator and finish the action"; the only limit it describes is the boot timeout) and the emulator's [command-line options](https://developer.android.com/studio/run/emulator-commandline) and [snapshots](https://developer.android.com/studio/run/emulator-snapshots) pages (a snapshot is saved on exit by default; nothing about a shutdown that hangs).

## Local databases only (devops-release, 24 Dec 2026)
The test harness empties account and family tables, so it refuses a database or API that is not on this computer: loopback, or an address this computer has on a Docker bridge (`docker0`, `br-*`). The rule is `e2e/support/local-only.ts`; there is no switch, and its messages never hold the connection string. A database URL must be a plain `postgres://` URL with one host; only `sslmode`, `connect_timeout` and `application_name` may follow `?`, and `PGHOSTADDR` or `PGSERVICE` in the environment is refused.

Where it runs: the integration suites (`local-only.setup.ts`), the Playwright config, `run-maestro.sh`, `run-local-pipeline.sh`, and the shared connectors `psqlDb`, `openDb`, `fn` and `signIn` (protected files: amendment `amend-local-db-guard.mjs`). `scripts/ci/local-only.test.mjs` fails when a harness file opens a connection of its own. The admin tools (`ops/restore.ts`, `bootstrap-owner.ts`, `publish-consent-texts.ts`) are not harness: they reach the hosted database on purpose, over verified TLS.

After the security review of 24 Dec 2026:
- A name that is set but empty is refused (libpq and `pg` would take the host from `PGHOST`). `VITE_SUPABASE_URL`, from the environment or the web app's own settings files, follows the same rule in the Playwright config.
- A tunnel or port forward on 127.0.0.1 passes the address check, so the harness reset also refuses, in the same transaction and before anything is removed, when `auth.users` holds an address outside `@example.test` (amendment `amend-release-safety-sr.mjs`). If your own local stack refuses because you signed in with a real account, start it again with `--fresh-stack` or `supabase db reset --workdir backend`. A new seeder must use `@example.test`.
- `scripts/ci/ci-runs-tests.test.mjs` fails when a `scripts/ci/*.test.mjs` file is not run by `ci.yml`; a real exception is listed in it with its reason.
