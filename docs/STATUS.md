# Status

Slice: 1 (walking skeleton), done 19 Dec 2026. Next: slice 2 (Google sign-in, invite-only sign-up, app lock, consent).

## Overnight plan (19 to 20 Dec 2026; the owner is away; for whichever session continues)
Work in this order. Use one branch and one PR each, and merge each PR when all 8 required checks are green (0 approvals).
Never push to `main`. Don't wait for the owner: decide routine things, and put real owner questions in the morning
batch below.
1. **PR #2, slice 1** (`feat/slice-1-skeleton`). Merge once all 8 checks are green. The Android pseudo-locale flow is
   quarantined and doesn't block (issue #3).
2. **Deploy PR** (`feat/deploy-backend`, pushed and built on this branch). Rebase it onto `main` after #2 merges, open
   the PR and merge it when green. The deploy run itself waits for the owner's approval in environment
   `production`, so leave it pending and move on.
3. **CI-speed PR**, in this order:
   1. Measure warm runs (Gradle, AVD, pnpm and Turborepo caches) once `main` has run, and record cold versus warm
      in ADR-008 and docs/CI.md.
   2. Keep superseded runs cancelled on PRs only; never on `main`.
   3. Affected-only jobs on PRs. A `changes` job uses Turborepo's graph to pick the jobs. Everything runs when the
      lockfile, root config, `.github/`, `.claude/protected-tests.txt` or the test harnesses change. Docs-only PRs
      run only `lint-types` and `security`. Every required check always reports; a job that isn't needed passes
      with a visible "not affected" note.
   4. The full suite runs on every push to `main` and nightly; a failure opens an issue.
   5. Only if warm Android is over 20 minutes: shard Maestro (no debug builds).

   Needs a fresh devops review, qa-lead approval, and two test PRs (web-only, and a `packages/core` change) that
   show which jobs ran in each.
4. **Slice 2.** Start with the issue #3 fix: the pseudo-locale flow on a second cold emulator boot, with the locale
   set at boot (`-prop persist.sys.locale=en-XA` is the candidate; the emulator docs list no `-change-locale`, so
   prove it in CI first). Un-quarantine it after 10 clean runs, with qa-lead approval. Then Google sign-in with
   the stand-in OIDC provider in CI (OD-019), invite-only sign-up, app lock and consent screens. Follow the
   docs/team/TEAM_LEAD.md loop: qa-lead tests first, protect them, delegate, review, merge.

**Hard stops** (stop that line of work, write it up below for the morning, and carry on with another unblocked
item): CI broken for reasons outside our control; a high or critical security finding; anything that needs a
secret, an account or a setting change; a cloud environment that can't push, open PRs or merge. That includes no
`gh` sign-in in the cloud (this laptop's `gh` login does not travel), and no network access to npm, Maven or Expo.
Don't try workarounds for missing access.

**Morning batch for the owner** (one list, each with options and a recommendation; add to it overnight):
- Approve the first `deploy-backend` run once the deploy PR has merged (Actions → deploy-backend → Review
  deployments). If a step fails on a token permission, the exact permission is named here.
- The remaining owner steps are in docs/OWNER_SETUP.md (checklist at the end).

| Slice | State | PRs | Evidence |
| --- | --- | --- | --- |
| 0 Discovery | merged | [#1](https://github.com/rahuldawda/family-health-records/pull/1) | docs/DISCOVERY_SUMMARY.md; fixtures validated (36 fixtures, 188 values); 82 stories trace 36 of 36 MVP REQs |
| 1 Walking skeleton | merged | [#2](https://github.com/rahuldawda/family-health-records/pull/2) | All 8 required checks green on the merged commit: see the PR's last CI run (first all-green: [run 50493311206](https://github.com/rahuldawda/family-health-records/actions/runs/50493311206)) |

Slice 1 test counts (CI run 50493311206): unit 201 (ops 130, i18n 49, mobile 18, core 2, web 2); pgTAP 29
in 2 files; Edge Function and ops integration 32 (5 files, local Supabase); web e2e 63 (21 tests in each of
Chromium, Firefox, WebKit, with axe at 360/768/1280 px, en-US/en-IN/en-XA); Maestro 2 flows on an API 36
emulator; 16 KB ELF alignment of 48 native libraries (with a self-test that a 4 KB library fails); golden 0 (harness only; the first golden tests come with the parser in slice 5); plus a real
backup and restore run (pg_dump through the local session pooler, age, S3 stand-in, restore: `ok`, `PASS`).
CI wall clock: the `android` job, 15.7 to 20.8 min with a cold Gradle cache (every PR run so far was cold; the
Gradle build alone varies from 11.6 to 16.4 min); every other job is under 3 min. **The 20-minute budget is not proven yet:**
warm-cache time is measured on the first PR after this merge; over 20 min goes to the owner with options (ADR-008).

Spikes settled (ADR-001, 002, 005, 007, 008): Maestro drives API 36 (no API 34 fallback); KVM works on the free
runner; Hermes has `Intl.PluralRules` for English (no polyfill); iOS prebuild runs on Linux; `pg_dump` works
through a session pooler locally (the hosted Mumbai pooler waits for the owner's secrets); TypeScript is 6.0.3
(typescript-eslint does not accept 7); Expo SDK 58 needs compileSdk 37 while the target stays API 36.

Reviews: qa-lead, security-engineer (approve with follow-ups), design-manager, web-qa, android-qa, devops-release
(fresh reviewer): all approve after two rounds of fixes. Acceptance tests: 30 files, protected
(`.claude/protected-tests.txt`); 7 edited with the qa-lead's approval (type casts, the compileSdk floor, one
flow comment; no assertion weakened). The 16 KB check covers both the zip and every native library's ELF segments.

Known issues and follow-ups (next ops PR unless noted):
- **Quarantined test, [issue #3](https://github.com/rahuldawda/family-health-records/issues/3):** the CI harness for the Android
  pseudo-locale flow failed twice in five runs at the mid-run locale restart (runs 50501125931 and 50503191241).
  With the qa-lead's approval, the flow still runs on every PR but no longer blocks; the job summary reports PASS,
  FAIL (HARNESS) or FAIL (FLOW). Web en-XA tests still block. It expires when the fix (locale set at emulator boot,
  no restart) has 10 clean runs, and no later than the start of slice 2. Releases still need it green
  (RELEASE_GATES G1).
- Security review M1, M5, M6: the usage keys and the backup key as specified could read documents or delete
  dumps. Part 2 of DISCOVERY_SUMMARY holds those three keys until list-only and write-only keys replace them.
- Security M4 (restore-test parity checks), L2 (DB password on the command line), L3 (watchdog silent when
  Supabase is down), L6 (`allowBackup` check in the APK), L7 (check the `ops` branch rule).
- STORY-098 AC6 "every table non-empty" must become a per-table list before the first legitimately empty table
  (qa-lead, slice 2). STORY-098 AC8-9 (deletion replay) wait for slice 9.
- **Next PR (the very next piece of work): deploy the migration and Edge Functions** to the hosted project with a
  workflow in environment `production` (the owner approves each run). Until then, the scheduled jobs find no ops
  functions (404) and skip with a "Not deployed yet" warning, not a failure: there are no daily failure emails,
  and a paused or unreachable project still fails loudly. `SUPABASE_URL` stays set (owner decision, 19 Dec 2026).
  Risk meanwhile: a free project pauses after about a week idle; whether the jobs' probe requests count as activity
  is not verified.
- Noto Sans is not bundled yet (system font); needed before Hindi in v1.1. Focus ring gap (tokens.md) comes
  with the first buttons in slice 2.
- Web tests: viewport projects, keyboard-only and 200% zoom runs, a CSP header test (web-qa).
- Android tests (android-qa, slice 2): a 360 dp / font scale 1.3 profile and a large-phone profile with
  assertions, 48 dp target checks, a TalkBack checklist, negative-control runs, a path filter for the
  `android` job, and the AVD cache key tied to the system image revision.

Owner actions (none blocks slice 2 code), all in docs/OWNER_SETUP.md with a checklist: add the 8 required checks
to `protect-main`; fix `SUPABASE_PROJECT_REF` (it holds the URL, not the ref); add `JOB_SECRET` and
`WATCHDOG_SECRET`; hold the three storage keys above. Quarterly restore checks: none yet (no backups until the secrets exist).
Open owner decisions: OD-022 (app name and package id, needed by slice 10).
