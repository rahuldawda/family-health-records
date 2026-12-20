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
| `.github/dependabot.yml` | Weekly grouped updates: npm (root workspace and `fixtures/generator`) and GitHub Actions. |
| `scripts/ci/` | `changes.mjs` and `changes.test.mjs` (which jobs run on a PR), `timing.sh` (job summary timings), `run-maestro.sh` (flows on the emulator), `secret-scan.mjs`, `check-licenses.mjs`, `check-repo-hygiene.mjs`. |

## Rules every job follows
- `permissions: {}` at the top of the workflow. Each job grants `contents: read` only; `security` also gets
  `security-events: write` (CodeQL upload). Checkout uses `persist-credentials: false`.
- Every third-party action is pinned to a full commit SHA with its version in a comment (table below).
  Dependabot proposes updates and keeps the pin style.
- Every job starts and reports on every PR, push to `main` and nightly run. There are no path filters and no job-level
  skips: a job that is not needed runs one step that writes "not affected" to its summary (see "Affected-only jobs").
- `concurrency` cancels a superseded run of the same PR (`cancel-in-progress` is true only for `pull_request`). Runs on
  `main` and nightly runs are never cancelled: their group is the run id, so they do not queue behind or replace each other.
- Install is `pnpm install --frozen-lockfile`. The pnpm version comes from `packageManager` (12.30.1), Node from
  `.nvmrc` (26).
- No retries on PR runs (TEST_STRATEGY section 14).
- `timeout-minutes` stops a hung job; it is not the budget. The budget is 20 minutes of wall clock per PR,
  which is the longest job, because the jobs run in parallel.

## Affected-only jobs (pull requests)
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
Push to `main` and the nightly run: all eight jobs, always, with no filtering.

On a pull request, classify every changed file. The first matching rule wins, and one file that matches rule 1 to 5 or 11
is enough to run everything:

| # | Changed file | Effect |
| --- | --- | --- |
| 1 | `pnpm-lock.yaml`, `pnpm-workspace.yaml`, root `package.json`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.nvmrc`, `.npmrc`, `.gitignore`, `.gitattributes` | **All 8 jobs** |
| 2 | anything under `.github/` (workflows, the setup action, Dependabot, CodeQL config) | **All 8 jobs** |
| 3 | the protected-test list (`.claude/protected-tests.txt`), or any file named in it | **All 8 jobs** |
| 4 | anything under `scripts/ci/` | **All 8 jobs** |
| 5 | test harnesses: `vitest*.config.*` anywhere, `playwright*.config.*` anywhere, `test/helpers/**` anywhere, `e2e/package.json` | **All 8 jobs** |
| 6 | documentation and agent configuration: `docs/**`, any `*.md`, `.claude/**` (except rule 3), `LICENSE*` | counts as docs (see below) |
| 7 | `fixtures/**` | `unit`, `golden` |
| 8 | `e2e/web/**` | `web-e2e` |
| 9 | `e2e/mobile/**` (Maestro flows) | `android` |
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
| `@fhr/backend` (`backend/supabase`) | `db`, `functions` |
| `@fhr/e2e` | nothing by itself: rules 8 and 9 pick the job by folder |
| a package not in this table | **All 8 jobs** (fail safe, and the self-test checks it) |

A job that runs, runs in full (`pnpm test`, not a subset). Affected-only decides whether a job runs, not what is inside it.
Examples, from the script's self-test: a web-only change runs `lint-types`, `unit`, `web-e2e`, `security`; a `packages/core`
change runs `lint-types`, `unit`, `golden`, `security`; an `@fhr/i18n` change also runs `web-e2e` and `android`; a migration runs
`lint-types`, `db`, `functions`, `security`. **When a new workspace package or a new job is added, update `PACKAGE_JOBS` in
`scripts/ci/changes.mjs` and this table**, or the package runs everything.

### Why the required checks still report
The workflow uses no job-level `if:` to skip a job and no `paths:` filter. A job whose steps are all skipped except one
is a normal, successful job, so branch protection sees a green check with the right name. This avoids relying on how GitHub counts
a skipped or never-created check. Not verified against GitHub's documentation on 20 Dec 2026: `docs.github.com` was not reachable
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

## Nightly and `main`: the full suite
`ci.yml` runs on every push to `main` and every night at 18:47 UTC (00:17 Asia/Kolkata; the `schedule` trigger). Both run all eight jobs
and never filter. Superseded-run cancellation is for pull requests only: each `main` and nightly run has its own concurrency group
(`github.run_id`), so none is cancelled and none replaces another that is waiting.

When any job fails on `main` or nightly, the `report-failure` job opens an issue titled "CI is failing on main or nightly" with the label
`ci-failure`, or comments on the one already open. The text is the commit, the failed job names and the run link only, never test output.
That job is the only one with `permissions: issues: write`; it uses the built-in `GITHUB_TOKEN` and no secret, and does not check out the code.
Close the issue when the cause is fixed; the next failure opens a new one. The nightly run is also a safety net for anything affected-only
missed on a PR. GitHub disables scheduled workflows in a public repository after 60 days without repository activity (ADR-005, "How a
missed run is noticed"); that applies to this schedule too.

## Cold versus warm timings (`android` job)
Wall clock of the `android` job, from each run's Timings summary. Cold means no Gradle cache from `main`.

| Run | Gradle cache | Wall clock |
| --- | --- | --- |
| PR #2 runs (slice 1) | cold | 15.7 to 20.8 min |
| `main`, first run (run 50513097732) | cold (nothing saved yet) | 22.9 min |
| PR #8, run 50514203729 | cold (it started before `main` had saved any cache) | 27.4 min |
| PR #9, first warm run | warm (Gradle, AVD, pnpm and Turborepo caches from `main`) | **PLACEHOLDER, to be filled in by the team lead: measured minutes and the Timings rows** |

Do not shard Maestro unless the warm number is over 20 minutes (ADR-008). With affected-only jobs, a PR that does not touch the mobile
app, the shared packages the app uses, or the lockfile does not run `android` at all; the full run still happens on `main` and nightly.

## Jobs
Wall clock per job, measured on PR #2 (runs 50491120059 and 50491455295). The `android` time is with cold
Gradle and AVD caches.

| Job | What it runs | Measured |
| --- | --- | --- |
| `lint-types` | `pnpm lint` (ESLint, `fhr/no-literal-strings`), `pnpm typecheck` (Turborepo, all packages), `node packages/i18n/src/check-keys.ts`, `pnpm --filter @fhr/mobile run check:ios-prebuild` (ADR-002 item 8; kept here so it stays out of the `android` long pole) | about 0.5 min |
| `unit` | `pnpm test` (Turborepo `test` in every package: Vitest plain `*.test.ts`, no network, no Docker) | about 0.4 min |
| `db` | Supabase CLI 3.7.0, `supabase start --workdir backend` (migrations applied; unused services excluded), `pnpm db:test` (`supabase test db`, pgTAP), then the real backup and restore run through the local session pooler ("End-to-end proof" below) | about 2.3 min |
| `functions` | `supabase start`, random masked `JOB_SECRET` and `WATCHDOG_SECRET` in a temp env file outside the repo, `supabase functions serve --env-file` in the background, wait until it answers, export `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_DB_URL` from `supabase status -o env`, then `pnpm --filter @fhr/backend test:int` and `pnpm --filter @fhr/ops test:int` | 1.8 to 2.9 min |
| `golden` | `pnpm test:golden` (`@fhr/core`, `vitest.golden.config.ts`). Slice 1 has no golden tests: the config sets `passWithNoTests` so the job passes; remove that flag when the first golden test lands | about 0.4 min |
| `web-e2e` | build `@fhr/web`, install Playwright Chromium, Firefox and WebKit with `--with-deps`, `pnpm e2e:web` (Playwright config in `apps/web`, tests in `e2e/web`, axe included). One job, not a matrix, so the check name stays `web-e2e`. Report uploaded only on failure | 1 to 1.7 min (63 tests) |
| `android` | JDK 17, Android platform and build tools, KVM udev rule, `prebuild:android`, `build:apk` (Gradle release), `zipalign -c -P 16 -v 4` (16 KB), `check:apk` (aapt2: target SDK 36 and permission allowlist), throwaway-key signing if the APK is unsigned, Maestro 2.14.0, emulator API 36 (AVD snapshot cache), flows STORY-095-api36-smoke then STORY-093-pseudo-locale (with en-XA as the emulator's system locale: a per-app locale does not survive the flow's clearState), then design screenshots. Maestro output and the screenshots of the synthetic screen are uploaded on every run and kept 7 days | 15.7 to 20.8 min with a cold Gradle cache (Gradle 11.6 to 16.4 min); warm-cache time not measured yet (needs `main` to run first). The long pole; see "Budget risk" |
| `security` | `check-repo-hygiene.mjs`, `secret-scan.mjs`, `pnpm audit --audit-level high --prod`, `check-licenses.mjs`, CodeQL `javascript-typescript` | 1 to 1.3 min |

### Why these choices in `security`
- Secret scan: a small Node script over `git ls-files`, using the same patterns as `.claude/hooks/pre-guard.mjs`
  plus a few more (GitHub fine-grained tokens, Google OAuth client secrets, Slack tokens, database URLs with a
  password and a real host). Reason: no download or licence, runs in under five seconds, and I could test it
  here against the real tree (it passes) and a seeded failure (it fails and prints no secret text). Limit: no
  entropy detection and no history scan. If the owner wants more, add gitleaks as a pinned binary with a
  checksum (v8.30.1, linux_x64 sha256 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`
  per the GitHub release asset digest, 19 Dec 2026) and expect to tune an allowlist for the fake URLs in `ops/test`.
- Licences: `pnpm licenses list --prod --json`, every package must have an SPDX expression satisfied by the
  allowlist in `scripts/ci/check-licenses.mjs` (MIT, ISC, BSD-2/3, Apache-2.0, 0BSD, BlueOak, CC0, Unlicense,
  Zlib, Python-2.0, CC-BY-4.0, MIT-0). Anything else fails until the team lead adds a reviewed exception.
- Protected-test integrity: every path in `.claude/protected-tests.txt` must exist and be tracked. The job
  also fails if anything under `private-fixtures/`, an environment file or a key file is tracked, or a
  `fixtures/**/expected.json` lacks `"synthetic": true` (TEST_STRATEGY section 13). It cannot detect an edited
  protected test; that is the team lead's review and the hook.
- Audit: `pnpm audit --audit-level high --prod`. Registry outages fail the job (no `--ignore-registry-errors`):
  re-run it.
- CodeQL is skipped on pull requests from forks and from Dependabot (their token is read-only, the upload
  would fail) and runs on `main` and on same-repository PRs.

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

Other pinned tools: Supabase CLI 3.7.0 (ADR-001), Maestro CLI 2.14.0 (`maestro.zip` sha256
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
| `SUPABASE_CLI_VERSION` | `3.7.0` | |

## Caches
| Cache | How | Key |
| --- | --- | --- |
| pnpm store | `actions/setup-node` with `cache: pnpm` | lockfile hash |
| Turborepo | `actions/cache` on `.turbo` | `turbo-<os>-<job>-<sha>`, restore by job prefix |
| Gradle | `gradle/actions/setup-gradle` | managed by the action; read-write on `main`, read-only on PRs |
| AVD snapshot | `actions/cache` on `~/.android/avd/*` and `~/.android/adb*`, built by a first emulator run on a miss | `avd-<os>-api<level>-google_apis-x86_64-v1` (bump `v1` to force a rebuild) |
| Playwright browsers | `actions/cache` on `~/.cache/ms-playwright` | lockfile hash |

GitHub scopes caches by branch: a PR can read caches written on `main` but not on other PRs. The first run
after a cache change is cold; the `push` to `main` run seeds the caches the next PRs use. GitHub evicts caches
after 7 days unused and keeps about 10 GB per repository (not re-verified today); the AVD and Gradle caches are the large ones.

## Timings (how to measure the 20-minute budget)
Each job ends with a "Timings" table in its run summary (Actions run page, "Summary"). The `android` table
shows the emulator boot time ("emulator booted" row, measured from the end of the AVD step to the first line of
the Maestro script) and each flow's time. After the first three runs, replace the estimates above with these numbers,
and lower the `android` `timeout-minutes` from 25 to 20.

## Budget risk (the `android` job)
Measured on PR #2, all with a **cold Gradle cache** (the Gradle cache is written on `main` only, so a PR branch stays
cold until `main` has run): 15.8, 17.2, 15.7 and 20.8 min per run. The Gradle release build alone took 11.6 to
16.4 min, and once passed a 15-minute step limit (run 50495542435). Cold runs can pass the 20-minute budget. AVD creation took 1.7 min once and is cached since (restore
about 0.5 min); boot, the locale switch and both flows take about 1.5 to 3 min.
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
`main.yml` (signed APK artifact, preview deploy) and `release.yml` (slice 10). The hosted-pooler run of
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
- Job-level `DO_NOT_TRACK=1` and `SUPABASE_TELEMETRY_DISABLED=1` switch the CLI's usage reporting off. Both names
  are read in the CLI 3.7.0 source (`shared/config/cli-settings.layer.ts`).

**Steps, in order.** Checkout, Node (from `.nvmrc`), Supabase CLI 3.7.0, read the project ref, `supabase link`,
`supabase db push --remote`, `supabase functions deploy --use-api` (no Docker needed), smoke check.

**Concurrency.** Group `deploy-backend`, `cancel-in-progress: false`. A running deploy is never cancelled, because
stopping `db push` half way could leave the database changed with no functions to match. A newer waiting run
replaces an older waiting one, so the owner only approves the latest. Not verified yet: whether a run that is waiting
for the owner's approval counts as waiting or as running here. If it counts as running, newer runs queue behind it
instead, which is safe but slower: approve or reject the older run first.

**Smoke check** (`node ops/deploy-smoke.ts`). It calls `ping()` and checks that every ops function answers 401
without its secret (deployed and gated). It prints `ok`, or `error:<code>` with `<code>` one of `config`, `ping`,
`functions`, `network`. It sends no secret and prints no response body.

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

| Workflow | Cron (UTC) | What it does | Heartbeat | Story |
| --- | --- | --- | --- | --- |
| `keep-alive.yml` | `17 3 * * *` | `node ops/keepalive.ts`: POST `rpc/ping` with the publishable key, then the keep-alive heartbeat | `keep-alive` | STORY-097 |
| `backup.yml` | `5 2 * * *` | `bash ops/backup.sh`: `pg_dump` (custom format, session pooler) piped into `age` (public recipients only), upload to B2 `db-backups` as `db-YYYY-MM-DD.dump.age` | `backup` | STORY-098 AC1-4 |
| `restore-test.yml` | `41 4 1 * *` | `ops/restore-test.sh` (fresh dump, throwaway key, restore into a service-container Postgres, PASS/FAIL), `ops/check-stored-dump.ts` (newest stored dump is under 48 h old and starts with the age header, never decrypted), `ops/retention-check.ts` (nothing older than 7 days, hidden versions included) | `restore-test` | STORY-098 AC5-7 |
| `usage.yml` | `11 4 * * *` | `ops/usage.ts` (R2 + B2 buckets with hidden versions + database size from `ops-usage`; one issue at 70%) and `ops/bucket-private.ts` (unsigned GET on each bucket) | `usage` | STORY-099 |
| `purge.yml` | `27 4 * * *` | `ops/purge.ts`: the four purge Edge Functions, in order (stubs until slice 4) | `purge` | STORY-082 |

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
no table in `public` is empty (and at least one exists), and the newest applied migration in
`supabase_migrations.schema_migrations` equals the newest file in `backend/supabase/migrations`. Consequence for
later slices: every `public` table needs at least one row in production, or the monthly restore test reports FAIL.

### End-to-end proof against real tools
The unit tests use fake `pg_dump`, `age` and `aws`. `ops/test/run-local-pipeline.sh` runs the real ones:

1. a MinIO container (S3 stand-in for B2) and a second throwaway Postgres start on localhost;
2. `ops/backup.sh` dumps the local Supabase database (through the session-mode pooler when
   `SUPABASE_DB_POOLER_URL` is set), encrypts to a throwaway age key, uploads;
3. the stored object is checked (age header, `check-stored-dump.ts`, `retention-check.ts`, decrypt with the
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
