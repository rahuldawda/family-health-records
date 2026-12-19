# CI

Owner: devops-release. Status: first draft, slice 1. Nothing here has run on GitHub yet: every time below
is an ESTIMATE until the first run, and the job summaries (see "Timings") replace the estimates.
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
| `.github/workflows/ci.yml` | The eight jobs. Triggers: `pull_request` and `push` to `main`. |
| `.github/actions/setup/action.yml` | Local composite action: pnpm, Node (from `.nvmrc`), pnpm store cache, Turborepo cache, `pnpm install --frozen-lockfile`. |
| `.github/dependabot.yml` | Weekly grouped updates: npm (root workspace and `fixtures/generator`) and GitHub Actions. |
| `scripts/ci/` | `timing.sh` (job summary timings), `run-maestro.sh` (flows on the emulator), `secret-scan.mjs`, `check-licenses.mjs`, `check-repo-hygiene.mjs`. |

## Rules every job follows
- `permissions: {}` at the top of the workflow. Each job grants `contents: read` only; `security` also gets
  `security-events: write` (CodeQL upload). Checkout uses `persist-credentials: false`.
- Every third-party action is pinned to a full commit SHA with its version in a comment (table below).
  Dependabot proposes updates and keeps the pin style.
- Every job runs on every PR and push to `main`. There are no path filters, so the required checks always report.
- `concurrency` cancels a superseded run of the same PR; runs on `main` are never cancelled.
- Install is `pnpm install --frozen-lockfile`. The pnpm version comes from `packageManager` (12.30.1), Node from
  `.nvmrc` (26).
- No retries on PR runs (TEST_STRATEGY section 14).
- `timeout-minutes` stops a hung job; it is not the budget. The budget is 20 minutes of wall clock per PR,
  which is the longest job, because the jobs run in parallel.

## Jobs
Times are estimates (ESTIMATE until the first run). Wall clock per job.

| Job | What it runs | Estimate |
| --- | --- | --- |
| `lint-types` | `pnpm lint` (ESLint, `fhr/no-literal-strings`), `pnpm typecheck` (Turborepo, all packages), `node packages/i18n/src/check-keys.ts`, `pnpm --filter @fhr/mobile run check:ios-prebuild` (ADR-002 item 8; kept here so it stays out of the `android` long pole) | 3-5 min |
| `unit` | `pnpm test` (Turborepo `test` in every package: Vitest plain `*.test.ts`, no network, no Docker) | 2-4 min |
| `db` | Supabase CLI 3.7.0, `supabase start --workdir backend` (migrations applied; unused services excluded), `pnpm db:test` (`supabase test db`, pgTAP) | 5-7 min |
| `functions` | `supabase start`, random masked `JOB_SECRET` and `WATCHDOG_SECRET` in a temp env file outside the repo, `supabase functions serve --env-file` in the background, wait until it answers, export `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_DB_URL` from `supabase status -o env`, then `pnpm --filter @fhr/backend test:int` and `pnpm --filter @fhr/ops test:int` | 6-9 min |
| `golden` | `pnpm test:golden` (`@fhr/core`, `vitest.golden.config.ts`). Slice 1 has no golden tests: the config sets `passWithNoTests` so the job passes; remove that flag when the first golden test lands | 1-2 min |
| `web-e2e` | build `@fhr/web`, install Playwright Chromium, Firefox and WebKit with `--with-deps`, `pnpm e2e:web` (Playwright config in `apps/web`, tests in `e2e/web`, axe included). One job, not a matrix, so the check name stays `web-e2e`. Report uploaded only on failure | 7-11 min |
| `android` | JDK 17, Android platform and build tools, KVM udev rule, `prebuild:android`, `build:apk` (Gradle release), `zipalign -c -P 16 -v 4` (16 KB), `check:apk` (aapt2: target SDK 36 and permission allowlist), throwaway-key signing if the APK is unsigned, Maestro 2.14.0, emulator API 36 (AVD snapshot cache), flows STORY-095-api36-smoke then STORY-093-pseudo-locale (en-XA set before, reset after). Maestro output uploaded only on failure | 16-24 min cold, about 12-18 warm. The long pole; see "Budget risk" |
| `security` | `check-repo-hygiene.mjs`, `secret-scan.mjs`, `pnpm audit --audit-level high --prod`, `check-licenses.mjs`, CodeQL `javascript-typescript` | 4-7 min |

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
Cannot be settled without a run. Cold, the sum of setup (about 2 min), prebuild (1-2), Gradle release build with
React Native native code (6-10, more if it compiles four ABIs), AVD creation (3-4), boot (1-3) and two flows
(2-4) can pass 20 minutes. Levers, in the order I would pull them:
1. Warm caches (Gradle on `main`, AVD snapshot): saves 5-8 minutes. This is built in.
2. Build only the ABIs the PR needs: `x86_64` for the emulator plus `arm64-v8a` for the 16 KB check, instead of all four
   (a `reactNativeArchitectures` Gradle property in `build:apk`; android-developer's script).
3. Splitting `android` into two jobs would change the required check names, so it is not done here. The fallbacks
   are ADR-008's and TEST_STRATEGY section 12's: shard Maestro across two emulator jobs, or run the emulator on
   `main` only and label PRs "emulator pending". Both need the team lead.
Slice 1 spikes this job answers: KVM on the standard runner (the `ls -l /dev/kvm` line and the boot row), and Maestro
on API 36 (the flows).

## Facts used by the Android jobs that I could not verify offline
- `supabase start -x ...` service names in the `db` job and the `PUBLISHABLE_KEY` / `ANON_KEY` / `API_URL` / `DB_URL`
  names printed by `supabase status -o env` in the `functions` job: both are from memory of CLI 2.x. A wrong name fails
  loudly (the job checks the variables are non-empty); fix on the first run.
- `adb shell cmd locale set-app-locales <pkg>` with no `--locales` clears the per-app locale.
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

## Not here yet
`main.yml` (signed APK artifact, preview deploy), `release.yml`, the five scheduled ops workflows, and the
restore-test evidence: written by other tasks. The one-off manual `pg_dump` through the session pooler that
SLICE1_ACCEPTANCE section 10 asks devops-release to run needs the test Supabase project and is not done; record
the result here when it is.
