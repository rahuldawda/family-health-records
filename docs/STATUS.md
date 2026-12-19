# Status

Slice: 1 (walking skeleton), done 19 Dec 2026. Next: slice 2 (Google sign-in, invite-only sign-up, app lock, consent).

## Overnight plan (19 to 20 Dec 2026; the owner is away; for whichever session continues)
Work in this order. Use one branch and one PR each, and merge each PR when all 8 required checks are green (0 approvals).
Never push to `main`. Don't wait for the owner: decide routine things, and put real owner questions in the morning
batch below.
1. ~~**PR #2, slice 1.**~~ Merged 19 Dec 2026 (see the table below).
2. ~~**Deploy PR.**~~ Merged as #8 (it replaces #4, which security blocked). **The deploy ran without approval**:
   see "Deploys before the environment is locked" below.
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
   set by a full `adb reboot` after `setprop persist.sys.locale en-XA` (no zygote restart; `-prop` is verified rejected: "only 'qemu.*' properties are supported", CI run 50527547723; the emulator docs list no `-change-locale`). Un-quarantine it after 10 clean runs, with qa-lead approval. Then Google sign-in with
   the stand-in OIDC provider in CI (OD-019), invite-only sign-up, app lock and consent screens. Follow the
   docs/team/TEAM_LEAD.md loop: qa-lead tests first, protect them, delegate, review, merge.

**Deploys before the environment is locked** (owner's instruction, 19 Dec 2026, evening). The `production`
environment has no required reviewer yet. Merging #8 therefore deployed straight away:
[run 50517225631](https://github.com/rahuldawda/family-health-records/actions/runs/50517225631). It applied 1 migration
(`20261219120000_ops_skeleton.sql`: `job_heartbeats`, `ping()`, the size function) and deployed 7 ops functions.
The smoke check said `ok`. The code was the reviewed code, and there is no health data on the project yet. Until the
owner locks the environment (docs/OWNER_SETUP.md section 0), any merge to `main` that touches `backend/supabase/**`
or `deploy-backend.yml` deploys without approval. The owner said not to block on that, but to keep deploys to a
minimum. So: batch backend changes into as few merges as possible, merge them only after a security review, and
record each deploy here with its run link and what changed. Other PRs merge as normal.
Deploys so far: 1 (above).

Scheduled jobs, checked by hand after the deploy (19 Dec 2026): keep-alive
[run 50524380317](https://github.com/rahuldawda/family-health-records/actions/runs/50524380317) printed `ok`, so
`JOB_SECRET` works end to end. Purge
[run 50524478276](https://github.com/rahuldawda/family-health-records/actions/runs/50524478276) passed; its
functions are still stubs. Backup and usage skip until their B2/R2 variables exist. Restore-test runs on the 1st
of the month.

**Hard stops** (stop that line of work, write it up below for the morning, and carry on with another unblocked
item): CI broken for reasons outside our control; a high or critical security finding; anything that needs a
secret, an account or a setting change; a cloud environment that can't push, open PRs or merge. That includes no
`gh` sign-in in the cloud (this laptop's `gh` login does not travel), and no network access to npm, Maven or Expo.
Don't try workarounds for missing access.

**Morning batch for the owner** (one list, each with options and a recommendation; add to it overnight):
- **Urgent: lock the `production` environment** (docs/OWNER_SETUP.md section 0). The first deploy ran without
  approval (see above). Steps: Settings → Environments → `production`; tick Required reviewers and add yourself;
  under Deployment branches and tags choose Selected branches and tags and add `main`; untick "Allow
  administrators to bypass configured protection rules". It worked with the existing token, so no permission
  needs adding. When you next renew that token, use the narrower permission list in OWNER_SETUP.
- Dependabot opened #5 (npm minor and patch) and #6 (npm major). Not reviewed yet; they go through CI and review
  like any other PR. #6 may need ADR-001 checks (pinned versions).
- **CI budget: warm `android` is 22.4 min, over the 20-minute target** (ADR-008; PR #9, run 50524982072). The Gradle,
  pnpm and AVD caches all hit, but the Gradle build still takes 12.6 min, mostly native compilation. The emulator
  and Maestro take about 9 min, and the issue #3 fix adds an estimated 2.5 to 5 min until measured. Options:
  A) affected-only jobs, so `android` builds and tests only when mobile code, shared packages or CI change, and
  passes "not affected" otherwise (being built now; planned anyway);
  B) on PRs, build only the x86_64 ABI the emulator runs; arm64-v8a and its 16 KB check run on `main` and nightly,
  so arm64 problems show up after merge, not before;
  C) accept about 22 to 27 min for PRs that touch mobile.
  Recommendation: A now, then B if PRs that touch mobile are still over 20 min. B's saving isn't measured yet.
- **An agent is waiting for you:** the devops agent building the CI-speed change stopped at a permission prompt
  for a shell command after you logged off. Answer it, or tell the team lead to restart that work.
- For information, slice 2 decisions the team lead made overnight (details in the slice 2 test PR):
  - Q1: the slice 1 screen becomes the signed-in Home, and the slice 1 smoke tests sign in first.
  - Q3: the first owner is created by an owner-run script that makes the family and an owner invite. The founder
    then joins through the normal consent flow (compliance agrees).
  - Q5: consent is withdrawn by "Withdraw consent and delete my account" in Settings, through one server
    function.
  - Q6: the Doctor Mode lock rules as the qa-lead read them.
  - A sign-in that never joins a family is purged after 24 h (THREAT_MODEL S5, REQ-034) (the existing `remove-orphan-auth-users` job).
- For later, not blocking: the Google OAuth client IDs for the manual real-Google check each release (OD-019,
  RELEASE_GATES G17), and counsel review of the DPDP reading in docs/compliance/. The official DPDP sources
  couldn't be reached from the cloud session, so that reading is unverified.
- The remaining owner steps are in docs/OWNER_SETUP.md (checklist at the end).

| Slice | State | PRs | Evidence |
| --- | --- | --- | --- |
| 0 Discovery | merged | [#1](https://github.com/rahuldawda/family-health-records/pull/1) | docs/DISCOVERY_SUMMARY.md; fixtures validated (36 fixtures, 188 values); 82 stories trace 36 of 36 MVP REQs |
| 1 Walking skeleton | merged | [#2](https://github.com/rahuldawda/family-health-records/pull/2) | All 8 required checks green on the merged head `32da7a2`: [run 50510006509](https://github.com/rahuldawda/family-health-records/actions/runs/50510006509) (`android` re-run once after a Gradle plugin download failure; code unchanged). First all-green: [run 50493311206](https://github.com/rahuldawda/family-health-records/actions/runs/50493311206). On `main` after the merge (`911fa39`): [run 50513097732](https://github.com/rahuldawda/family-health-records/actions/runs/50513097732), 8 of 8 green |
| Deploy backend (STORY-097) | merged, deployed | [#8](https://github.com/rahuldawda/family-health-records/pull/8) (replaces [#4](https://github.com/rahuldawda/family-health-records/pull/4)) | 8 of 8 green: [run 50514203729](https://github.com/rahuldawda/family-health-records/actions/runs/50514203729). Unit 244 (ops 173, i18n 49, mobile 18, core 2, web 2). Security (blocked, then approve with follow-ups) and devops (approve). The qa-lead changed the protected deploy test: `cancel-in-progress` false, plus a main-only test. Deploy [run 50517225631](https://github.com/rahuldawda/family-health-records/actions/runs/50517225631): smoke `ok` |

Slice 1 test counts (CI run 50493311206): unit 201 (ops 130, i18n 49, mobile 18, core 2, web 2); pgTAP 29
in 2 files; Edge Function and ops integration 32 (5 files, local Supabase); web e2e 63 (21 tests in each of
Chromium, Firefox, WebKit, with axe at 360/768/1280 px, en-US/en-IN/en-XA); Maestro 2 flows on an API 36
emulator; 16 KB ELF alignment of 48 native libraries (with a self-test that a 4 KB library fails); golden 0 (harness only; the first golden tests come with the parser in slice 5); plus a real
backup and restore run (pg_dump through the local session pooler, age, S3 stand-in, restore: `ok`, `PASS`).
CI wall clock: the `android` job, 15.7 to 27.4 min with a cold Gradle cache; every other job is under 3 min. Every
run so far was cold. That includes `main`'s first run (22.9 min, run 50513097732) and PR #8 (27.4 min, run
50514203729), which started before `main` had saved any caches. **The 20-minute budget is not met cold.** Warm time
is measured on the next PR that starts after a `main` run has finished; over 20 min goes to the owner with options
(ADR-008).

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
  pseudo-locale flow failed at the mid-run locale restart (runs 50501125931 and 50503191241; 3 of about 7 runs overall). The harness now boots a second time, sets the locale and does a full reboot.
  With the qa-lead's approval, the flow still runs on every PR but no longer blocks; the job summary reports PASS,
  FAIL (HARNESS) or FAIL (FLOW). Web en-XA tests still block. It expires when the fix (locale set at emulator boot,
  no restart) has 10 clean runs, and no later than the start of slice 2. Releases still need it green
  (RELEASE_GATES G1).
- Security review M1, M5, M6: the usage keys and the backup key as specified could read documents or delete
  dumps. Part 2 of DISCOVERY_SUMMARY holds those three keys until list-only and write-only keys replace them.
- Security M4 (restore-test parity checks), L2 (DB password on the command line), L3 (watchdog silent when
  Supabase is down), L6 (`allowBackup` check in the APK), L7 (check the `ops` branch rule).
- STORY-098 AC6 "every table non-empty" must become a per-table list before the first legitimately empty table
  (qa-lead, slice 3). Until then `scripts/ci/restore-fixture.sql` gives every slice 2 table one synthetic row in the `db` job, and every
  new table needs a row added there. STORY-098 AC8-9 (deletion replay) wait for slice 9.
- The migration and ops functions are deployed (#8), so the keep-alive now really runs `ping()` and records a
  heartbeat every day.
- Deploy follow-up (security F2): add a test that a `db push` cut off between two migration files recovers on a
  re-run (local Supabase), before the first non-trivial migration. Still to confirm on a real run: the dashboard
  labels for the token's permissions, and how a run waiting for approval behaves under concurrency (docs/CI.md).
- Issue #3: the pseudo-locale flow failed again on the merged head (run 50510006509). "Emulator not ready" appeared
  after both restarts even though the locale had changed both times, so the readiness probe is the likely fault.
  The quarantine stays; the fix is slice 2 work.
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
