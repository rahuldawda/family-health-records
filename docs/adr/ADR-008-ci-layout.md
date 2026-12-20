# ADR-008: CI layout

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead · Reviewers: devops-release, qa-lead, security-engineer

## Context
GitHub Actions, public repository, free standard runners. Facts checked on 19 Dec 2026:
- Standard GitHub-hosted runners are free for public repositories
  (https://docs.github.com/en/billing/concepts/product-billing/github-actions).
- `ubuntu-latest` is Ubuntu 24.04 with 4 vCPU and 16 GB RAM for public repositories, and its
  docs say Linux runners support hardware acceleration for Android SDK tools
  (https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
- android-emulator-runner v2.38.0 needs a KVM udev-rule step first
  (https://github.com/ReactiveCircus/android-emulator-runner).
- Whether Maestro officially supports this setup was not verified.

The test levels come from docs/testing/TEST_STRATEGY.md (qa-lead). The budget is under 20 minutes
per PR.

## Decision
### Workflows
| File | Trigger | Jobs |
| --- | --- | --- |
| `ci.yml` | pull request, push to `main`, nightly schedule | `lint-types`, `unit`, `db` (local Supabase, migrations, pgTAP), `functions` (Edge Function contract tests), `golden` (extraction golden tests, reports precision and recall), `web-e2e` (Playwright: Chromium, Firefox, WebKit; sharded; axe), `android` (prebuild, Gradle build, 16 KB check, emulator API 36, Maestro), `security` (dependency audit, CodeQL, secret-pattern scan, licence check) |
| `main.yml` | push to `main` | release-variant APK signed with a CI-only key, as an artifact; web preview deploy to Cloudflare Pages |
| `release.yml` | tag `v*.*.*` | signed APK and its SHA-256, SBOM, draft GitHub Release (the owner publishes it); production web deploy; production migrations. The last two need approval of the `production` environment |
| `keep-alive.yml`, `backup.yml`, `restore-test.yml`, `usage.yml`, `purge.yml` | schedules (ADR-005) | as in ADR-005 |

### Rules
- Every third-party action is pinned to a commit SHA, with the version in a comment.
  `permissions: {}` sits at the top of each workflow, and each job grants only what it needs.
- No secrets reach `pull_request` jobs, so forks never see them. Signing and deploys run only
  on `push` and tags.
- Caches: the pnpm store, Turborepo, Gradle and an AVD snapshot.
- PRs run only the jobs their change affects (see "Update 2, 20 Dec 2026" below). A full run happens on `main` and nightly.
- The `android` job is the long pole. It runs in parallel with the rest and uses one emulator
  at API 36. If it can't meet 20 minutes, Maestro shards across two emulator jobs and the
  qa-lead names the smoke subset that blocks PRs; the full suite then runs on `main`.
- Required status checks, which the owner names in the ruleset: `lint-types`, `unit`, `db`,
  `functions`, `golden`, `web-e2e`, `android`, `security`. Each job always reports a status,
  even when the path filter skips its work, so required checks never hang.
- Dependabot (free) runs weekly grouped updates for npm and GitHub Actions.
- `docs/CI.md` (devops-release, slice 1) documents every job, its time and how to re-run it.

### Environments
| Environment | Holds | Approval |
| --- | --- | --- |
| `ops` | the database pooler URL, the B2 backup key, the read-only usage keys and `JOB_SECRET` (ADR-005) | none, but limited to the `main` branch |
| `preview` | a Cloudflare token with Pages edit rights only | none, limited to `main` |
| `production` | the APK release signing secrets, the Cloudflare token, the Supabase access token and the database password | the owner approves each run |

`main.yml` signs its release-variant APK with a CI-only key, never the release key. Only
`release.yml` uses the release key. Exact names are in docs/OWNER_SETUP.md.

## Consequences
- The emulator job's runtime is the main risk to the budget. Slice 1 measures it.
- Approving releases and production migrations is a per-run click for the owner.

## Slice 1 results (19 Dec 2026, PR #2)
- **KVM works on the standard free `ubuntu-latest` runner** after the udev rule; the API 36
  `google_apis` x86_64 emulator boots and runs Maestro (CI run 50491455295).
- **Maestro 2.14.0 drives API 36.** The OD-017 fallback to API 34 is not needed; the emulator API
  level stays one variable (`ANDROID_API_LEVEL`) in case that changes.
- **Measured `android` job, cold Gradle cache (every slice 1 PR run was cold: the Gradle cache is
  written on `main` only):** 15.8 min (run 50491455295), 17.2 min (50493311206, with the locale
  switch and screenshots), 15.7 min (50497236795, AVD restored from cache), 20.8 min (50498945611).
  The Gradle release build alone took 11.6 to 16.4 min, so runner speed varies a lot. **A cold PR run is
  15.7 to 20.8 min: it can pass the 20-minute budget.**
- **Warm-cache time: not measured yet.** It needs `main` to run once and write the Gradle cache; the
  first PR after slice 1 merges measures it and the result is recorded here and in docs/CI.md. If a
  warm PR run is over 20 min, it goes to the owner with options (ADR-008 rules above: build only when
  mobile paths change and reuse the last `main` APK otherwise; emulator on `main` only; or raise the
  budget). The job limit (30 min) and the Gradle step limit (20 min) are safety nets, not the budget.
- **Other jobs, measured:** lint-types about 0.5 min, unit 0.4, golden 0.4, security 1 to 1.3,
  db 2.3 (with the real backup and restore run), functions 1.8 to 2.9, web-e2e 1 to 1.7 (63 tests,
  three browsers, one job). The PR wall clock is the `android` job.
- **Changes from the plan above:** Playwright first ran as one `web-e2e` job without sharding (63 tests
  in about a minute), because a matrix would rename the required check. **Update, 20 Dec 2026:** slice 3 made it 849 tests, about 17 a minute
  with one worker per database (CI run 50599074402: 300 tests in the 20-minute limit; the full suite is about 49 min). It is now a matrix of five
  jobs `web-e2e (shard i/5)`, each with its own local stack, and a final job named exactly `web-e2e` that needs them and fails if any shard failed,
  so the required check name is unchanged and the ruleset needs no edit. Estimated 13.5 min per shard (not yet measured); numbers and the
  choice of five in docs/CI.md, "web-e2e shards". The same run showed the `android` job needs 75 min, not 30 or 45, when the nightly tier runs on a PR.
- CodeQL analyses application, backend, ops and CI code; test doubles and fixtures are excluded
  (`.github/codeql/codeql-config.yml`).

## Update, 20 Dec 2026 (drafted by devops-release, accepted by the team lead)
Owner decisions of 20 Dec 2026:
- **A PR stops when a job fails.** A non-required job `fail-fast` runs on pull requests only, polls the run's jobs and cancels the run when one fails (`permissions: actions: write` on that job alone). `main`, nightly and manual runs are not cancelled.
- **PRs build Android for x86_64 only** (the emulator's ABI). `main`, nightly and manual runs keep `x86_64` and `arm64-v8a`. The 16 KB checks run on whatever libraries the APK holds, so on PRs they check the x86_64 libraries. **arm64 problems now surface after merge, on `main` and nightly, not on the PR. This is the owner's decision of 20 Dec 2026**, taken to cut the PR wall clock; it replaces "arm64-v8a for phones and the 16 KB check" on PRs in the decision above.
- Jobs check that the ports they bind are free before the stack starts (`scripts/ci/check-ports.sh`).
Details: docs/CI.md, "Update, 20 Dec 2026".

## Update 2, 20 Dec 2026: affected-only PR jobs, nightly full run, warm timing
Status: proposed by devops-release; qa-lead approves the affected rules; the team lead owns this ADR. It sits on top of the update above (fail-fast, x86_64-only PR builds, port checks), which stays as is.

### Decision
- **A `changes` job picks the jobs on pull requests.** It uses `turbo ls --affected --output json` (Turborepo 2.11.17, flags confirmed
  with the installed CLI's `--help` on 20 Dec 2026) with `TURBO_SCM_BASE=HEAD^1` and `TURBO_SCM_HEAD=HEAD` on the PR's merge commit, and maps
  the affected packages to jobs in `scripts/ci/changes.mjs`. The rules are written out in docs/CI.md, "Affected-only jobs": the lockfile,
  root config, `.github/`, the protected-test list, `scripts/ci/` and the test harnesses run everything; docs-only PRs run `lint-types`
  and `security`; an unknown file or package runs everything.
- **Required checks always report.** All eight jobs keep their names and always start. A job that is not needed runs a single step
  that writes "not affected" to its summary and passes; every other step is conditional. There is no job-level `if:` skip and no
  `paths:` filter, so the check is never missing or pending. Rejected: job-level skips, because how GitHub counts a skipped required
  check could not be verified from the writing session (docs.github.com not reachable, 20 Dec 2026), and a second job sharing a check
  name, for the same reason.
- **`fail-fast` ignores `changes`.** If `changes` fails, every job runs; the polling job must not cancel the run for it.
- **The full suite runs on every push to `main` and nightly** (18:47 UTC; the nightly run takes the design screenshots, owner decision OD-024, by setting `DESIGN_SCREENS=1` for `schedule`). A failure opens an issue, or comments on the open one, from a
  `report-failure` job with `issues: write` on that job only and the built-in `GITHUB_TOKEN`. No new secret and no new service.
- **Superseded runs are cancelled on pull requests only.** The existing `cancel-in-progress` expression already did that. One change:
  the group for non-PR runs was the ref, so a burst of pushes to `main` could replace a queued run (a concurrency group keeps one running
  and one pending run, and a newer pending run cancels the older pending one: from memory of GitHub's docs, not re-read). The group is now
  the run id for non-PR runs, so every push to `main` and every nightly run executes.
- **Dependabot ignores** (`.github/dependabot.yml`): react, react-dom and react-native minor and patch; typescript major; expo* major.

### Consequences
- A PR that touches only the web app skips the emulator, the databases and the golden run. `packages/core` is used by both apps, so a core change also runs `web-e2e` and `android` through the graph; a migration runs `db`, `functions`, `web-e2e` and `android`, because those jobs start the local backend. The
  `changes` job adds about 0.5 min before the other jobs start (to be measured on the first runs).
- The rules have to be kept in step with the repository: a new workspace package without an entry in `PACKAGE_JOBS` runs everything
  (safe, slow). The nightly run catches anything the rules missed.
- Maestro is not sharded: that waits for the warm `android` time.

### Cold versus warm `android` timings
| Run | Gradle cache | Wall clock |
| --- | --- | --- |
| PR #2 runs | cold | 15.7 to 20.8 min |
| `main`, first run (50513097732) | cold | 22.9 min |
| PR #8 (50514203729), started before `main` saved any cache | cold | 27.4 min |
| PR #11, run 50587110482 (05:40:30 to 05:57:58), no screenshots | warm | **17.5 min** |
| PR #11, run 50585445446, with design screenshots | warm | **18.3 min** |

The warm time is under 20 minutes with and without screenshots, so Maestro is not sharded. The runs above were x86_64-only PR builds (the update above).
If warm runs pass 20 minutes later, the options stay as in the rules above (shard Maestro with no debug builds, or emulator on `main`
only); sharding stays inside the `android` check so the required name does not change.
