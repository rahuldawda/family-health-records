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
| `ci.yml` | pull request, push to `main` | `lint-types`, `unit`, `db` (local Supabase, migrations, pgTAP), `functions` (Edge Function contract tests), `golden` (extraction golden tests, reports precision and recall), `web-e2e` (Playwright: Chromium, Firefox, WebKit; sharded; axe), `android` (prebuild, Gradle build, 16 KB check, emulator API 36, Maestro), `security` (dependency audit, CodeQL, secret-pattern scan, licence check) |
| `main.yml` | push to `main` | release-variant APK signed with a CI-only key, as an artifact; web preview deploy to Cloudflare Pages |
| `release.yml` | tag `v*.*.*` | signed APK and its SHA-256, SBOM, draft GitHub Release (the owner publishes it); production web deploy; production migrations. The last two need approval of the `production` environment |
| `keep-alive.yml`, `backup.yml`, `restore-test.yml`, `usage.yml`, `purge.yml` | schedules (ADR-005) | as in ADR-005 |

### Rules
- Every third-party action is pinned to a commit SHA, with the version in a comment.
  `permissions: {}` sits at the top of each workflow, and each job grants only what it needs.
- No secrets reach `pull_request` jobs, so forks never see them. Signing and deploys run only
  on `push` and tags.
- Caches: the pnpm store, Turborepo, Gradle and an AVD snapshot.
- PRs use Turborepo's "affected" filter. A full run happens on `main` and nightly.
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
- **Changes from the plan above:** Playwright runs as one `web-e2e` job without sharding (63 tests
  in about a minute), because a matrix would rename the required check. Turborepo's affected filter
  is not used on PRs yet: the full run is short enough. Revisit both when the suite grows.
- CodeQL analyses application, backend, ops and CI code; test doubles and fixtures are excluded
  (`.github/codeql/codeql-config.yml`).

## Update, 20 Dec 2026 (drafted by devops-release, accepted by the team lead)
Owner decisions of 20 Dec 2026:
- **A PR stops when a job fails.** A non-required job `fail-fast` runs on pull requests only, polls the run's jobs and cancels the run when one fails (`permissions: actions: write` on that job alone). `main`, nightly and manual runs are not cancelled.
- **PRs build Android for x86_64 only** (the emulator's ABI). `main`, nightly and manual runs keep `x86_64` and `arm64-v8a`. The 16 KB checks run on whatever libraries the APK holds, so on PRs they check the x86_64 libraries. **arm64 problems now surface after merge, on `main` and nightly, not on the PR. This is the owner's decision of 20 Dec 2026**, taken to cut the PR wall clock; it replaces "arm64-v8a for phones and the 16 KB check" on PRs in the decision above.
- Jobs check that the ports they bind are free before the stack starts (`scripts/ci/check-ports.sh`).
Details: docs/CI.md, "Update, 20 Dec 2026".
