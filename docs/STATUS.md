# Status

Slice: 3 ("the owner sets up the family": invites with QR, roles and ownership transfer, managed and child profiles,
handover bound to the person's Google email, the under-18 age gate, activity log), merged and deployed 20 Dec 2026 (PR #13).
Next: slice 4 as small PRs that merge one by one; plan in docs/stories/TRACEABILITY.md.

## Branch ledger (open PRs; update at every merge, see docs/team/TEAM_LEAD.md "Branches and PRs")
| PR | Branch | Owner | Waiting for |
| --- | --- | --- | --- |
| [#15](https://github.com/rahuldawda/family-health-records/pull/15) | `feat/s4-3-documents-schema` | backend-engineer | security re-check of the hardening (M3, M4, L13, L14), CI |
| [#17](https://github.com/rahuldawda/family-health-records/pull/17) | `feat/s4-1-calm-choice` | react-developer | design-manager, CI (security approved) |
| [#18](https://github.com/rahuldawda/family-health-records/pull/18) | `ci/local-loop` | devops-release | CI; auto-merge on (security approved) |
| [#19](https://github.com/rahuldawda/family-health-records/pull/19) (this PR) | `feat/s4-4-consent-withdrawal` | backend-engineer | security, design-manager, compliance re-check, CI |
| [#20](https://github.com/rahuldawda/family-health-records/pull/20) | `feat/s4-2-calm-shell` | react-developer | stacked on #17; design-manager |
| none yet | `feat/s4-5-leave`, `feat/s4-6-remove-member`, `feat/s4-7-storage-links` (qa-lead tests) and their `-be` branches | backend-engineer | implementation in progress |
| none yet | `ci/minio-storage` | devops-release | MinIO for the S4-7 storage tests, in progress |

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
Deploys so far: 3. The third: PR #13 (slice 3) merged 20 Dec 2026; [run 50623385968](https://github.com/rahuldawda/family-health-records/actions/runs/50623385968)
applied the 7 slice 3 migrations (`20261220100000` to `20261220160000`) and deployed the slice 3 functions, smoke `ok`. Invites
need the `WEB_ORIGIN` function secret on hosted (OWNER_SETUP); joining limits are 30 an hour per address (OD-025).
Earlier: 2. The second: PR #11 merged 20 Dec 2026, after the owner had looked at the screenshots and said to
continue before locking the environment.
[Run 50588631787](https://github.com/rahuldawda/family-health-records/actions/runs/50588631787) applied
`20261219130000_slice2_accounts_invites_consent.sql` and `20261219130100_slice2_functions_policies.sql` and deployed
the slice 2 functions, with smoke `ok`. No one can join yet: `RATE_LIMIT_HMAC_KEY` is unset, so the invite functions
answer 503; the consent texts are not seeded on hosted (seed only), so `redeem_invite` refuses with `consent_missing`;
and the Google provider and hosted Auth settings (G26) are the owner's steps.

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

**Morning batch for the owner** (one list, most urgent first; each has options and a recommendation):
1. **Lock the `production` environment** (docs/OWNER_SETUP.md section 0). The first deploy ran without approval
   (see above). Settings → Environments → `production`: tick Required reviewers and add yourself; under
   Deployment branches and tags choose Selected branches and tags and add `main`; untick "Allow administrators to
   bypass configured protection rules". When you next renew the deploy token, use the narrower permission list in
   OWNER_SETUP.
2. **Slice 2 is merged and deployed (PR #11, 20 Dec 2026); the owner looked at the screenshots.** No one can join
   until steps b) and c) are done and the texts are final.
   b) **Set `RATE_LIMIT_HMAC_KEY`** as a Supabase function secret (`openssl rand -hex 32`; OWNER_SETUP section 1).
      Without it, the invite functions answer 503 (fail closed).
   c) **Hosted Auth settings (release gate G26, no waiver):** sign-ups allowed; Email, Phone and Anonymous off;
      the Before User Created hook on and pointing at `public.hook_before_user_created`; Google the only provider,
      with "Skip nonce checks" and "Allow users without an email" off; manual linking off. Keep a dated note with
      screenshots (no keys) for the security engineer.
   d) **Google OAuth (OD-019, G17):** create the web and Android client IDs. The web app uses Google's OIDC
      redirect (`response_type=id_token`, no Google script), so its redirect URI must be registered. This is
      unverified against Google's current docs, and your manual real-Google check each release is the only proof.
3. **Consent texts: two features to build, then counsel.** Drafts are in `docs/compliance/consent-texts/` (not published on
   hosted; joins answer `consent_missing` until they are). Answered 22 Dec 2026 (OD-029 to OD-033 in docs/OWNER_DECISIONS.md):
   grievance contact (the owner, shown in the app, not in git), consent-proof retention (deletion record 12 months, UNVERIFIED),
   policy-change wording, deletion email (option A). **Decided 23 Dec 2026 (OD-030, option A):** files stay on R2 and B2 outside India (text says "outside India, in Europe"; the Europe options are UNVERIFIED), reviewed before any public or store release. The privacy text has no `[OPEN]` left (`privacy-841f8df9`, dated 23 Dec). Two features the text promises must be built before publishing: the contact line in the app, and asking people
   to agree again after a policy change. Publishing: `docs/PROD_SETUP.md` step 13a.

   Counsel should also review the DPDP reading in `docs/compliance/` (official sources were blocked from the cloud
   session) and the points compliance listed: is "everyone sees everything, or leave" valid; is a parent's own
   statement enough; who is the data fiduciary; and is storage outside India allowed.
   Release gate G25 also blocks release until in-app deletion and data download (STORY-087 and STORY-088, slice 4)
   exist, because the texts promise them.
   **Release hold S4-4 (20 Dec 2026, compliance B1):** no build that contains the consent withdraw and undo screens
   (STORY-101, PR #19) is released until S4-10 (the deletion job, STORY-101 AC12 and AC13) is merged and verified,
   because those screens promise deletion by a date. Merging to main is allowed; nothing deploys the web app on merge.
   The undo deadline now shows the date and the time in India time (compliance M3, done in this PR). Still before that
   release: the owner and counsel decide what record of a withdrawal is kept after deletion (compliance H2; recommendation:
   a minimal pseudonymised record for a fixed period), and S4-10 picks profiles to delete by their withdrawn consent.
   S4-10 condition (security M6, re-review of PR #19): consent records cascade away with the recorder's account, so a
   withdrawn profile could later look "never withdrawn". Before S4-10 or STORY-088 account deletion, store the withdrawal
   on the profile (e.g. `profiles.consent_withdrawn_at`, set by withdraw, cleared by undo), use it in
   `app.managed_consent_live` and the S4-10 selection, and add the pgTAP cell from docs/security/reviews/slice-4-s4-4.md.
4. **Doctor Mode when the app lock is off** (touches OD-004). Security recommends that leaving Doctor Mode always
   asks for the phone's screen lock, even with the app lock off. Recommendation: yes. The test currently pins
   "leaving is immediate"; changing it is a small slice 7 change.
5. **Android minimum version.** Fingerprint unlock on Android 7 to 8.1 needs `USE_FINGERPRINT`, which stays
   blocked, so those phones fall back to PIN or pattern (safe). Options: keep that, or raise minSdk to 28
   (Android 9), which drops older phones. Recommendation: keep the fallback unless a family member's phone is
   below Android 9.
6. **For confirmation:** the release APK now allows `USE_BIOMETRIC` as well as `INTERNET` (app lock; compliance
   approved; DATA_INVENTORY updated).
7. **CI budget: warm `android` is 22.4 min, over the 20-minute target** (ADR-008; PR #9, run 50524982072). Options:
   A) affected-only jobs, so `android` builds and tests only when mobile code, shared packages or CI change
   (planned);
   B) on PRs, build only the x86_64 ABI the emulator runs, and arm64-v8a with its 16 KB check on `main` and nightly;
   C) accept about 22 to 27 min for PRs that touch mobile.
   Recommendation: A, then B if still over. Slice 2's Maestro flows add time; measured on PR #11.
8. **An agent is waiting for you:** the devops agent building the CI-speed change stopped at a permission prompt
   after you logged off. Answer it, or tell the team lead to restart that work.
9. **Network access for this environment, optional:** `dl.google.com` (to check the Credential Manager library
   versions; they come from a community package and memory, and CI compiles them) and the Actions artefact host
   (item 2a). Both are blocked by this cloud environment's allowlist.
10. **Commit trailers:** several agent commits say "Claude Sonnet 5.5" because those agents run on Sonnet. That is
    accurate. The earlier question about the qa-lead's slice 1 commit is the same.
11. **Slice 3 scope question: may the owner cancel an unused invite?** The threat model assumes the owner can revoke
    one (a link sent to the wrong person on WhatsApp); STORY-066 lists it as not in the PRD. Options: A) add it as a
    small approved action, like OD-010; B) leave it out and record the risk. Recommendation: A. Until you answer it
    stays out of slice 3.
12. **A one-line check on hosted, when convenient (security L7):** in the Supabase SQL editor run
    `select count(*) from public.invites where claim_profile_id is not null and used_at is null;`. It should be 0.
    Only an admin script can create such a row, and slice 3 PR 5 closes the path.
13. **Hosted Auth audit log, advisory (security H1, compliance):** Supabase Auth keeps its own sign-in audit rows
    (email, Google name, IP). Slice 3 deletes them when an under-18 person is refused and in the orphan purge. If the
    hosted project lets you stop Auth writing these rows to the database, consider it; neither the team nor compliance
    has verified that the setting exists. Not a release blocker.

For information, decisions the team lead made overnight. Details are in PR #11 and the slice 2 acceptance contract:
- **Q1:** the slice 1 screen becomes the signed-in Home.
- **Q3:** the first owner is created by a script, then joins through consent.
- **Q4:** distinct invite codes only after a verified Google token.
- **Q5:** consent is withdrawn by "Withdraw consent and delete my account", through one server function.
- **Q6:** the Doctor Mode lock rules as the qa-lead read them.
- **Sessions:** a refused refresh wipes the session.
- **Orphans:** an orphan is a sign-in with no account, purged after 24 h.
- **Invite claims:** bound to the Google account ID.
- **App lock with no screen lock:** "Sign in again with Google", which never unlocks.
- **Mobile Google sign-in:** our own Kotlin Credential Manager module (the free library has no nonce option).
- **Web session:** stays in localStorage, with the strict CSP (ADR-006).
- **Dependabot PRs #5 and #6:** closed (they broke the Android build and TypeScript linting; ADR-001 pins).
- **Release-only placeholder checks:** they run only with `FHR_RELEASE_GATES=1`. No workflow sets it yet; the
  release workflow (slice 10) must, or those gates never run.

The remaining owner steps are in docs/OWNER_SETUP.md (checklist at the end).

| Slice | State | PRs | Evidence |
| --- | --- | --- | --- |
| 0 Discovery | merged | [#1](https://github.com/rahuldawda/family-health-records/pull/1) | docs/DISCOVERY_SUMMARY.md; fixtures validated (36 fixtures, 188 values); 82 stories trace 36 of 36 MVP REQs |
| 1 Walking skeleton | merged | [#2](https://github.com/rahuldawda/family-health-records/pull/2) | All 8 required checks green on the merged head `32da7a2`: [run 50510006509](https://github.com/rahuldawda/family-health-records/actions/runs/50510006509) (`android` re-run once after a Gradle plugin download failure; code unchanged). First all-green: [run 50493311206](https://github.com/rahuldawda/family-health-records/actions/runs/50493311206). On `main` after the merge (`911fa39`): [run 50513097732](https://github.com/rahuldawda/family-health-records/actions/runs/50513097732), 8 of 8 green |
| Deploy backend (STORY-097) | merged, deployed | [#8](https://github.com/rahuldawda/family-health-records/pull/8) (replaces [#4](https://github.com/rahuldawda/family-health-records/pull/4)) | 8 of 8 green: [run 50514203729](https://github.com/rahuldawda/family-health-records/actions/runs/50514203729). Unit 244 (ops 173, i18n 49, mobile 18, core 2, web 2). Security (blocked, then approve with follow-ups) and devops (approve). The qa-lead changed the protected deploy test: `cancel-in-progress` false, plus a main-only test. Deploy [run 50517225631](https://github.com/rahuldawda/family-health-records/actions/runs/50517225631): smoke `ok` |
| Docs: README and STATUS | merged | [#9](https://github.com/rahuldawda/family-health-records/pull/9) | 8 of 8 green: [run 50524982072](https://github.com/rahuldawda/family-health-records/actions/runs/50524982072) (the first warm-cache run: `android` 22.4 min). README rewritten; `check-repo-hygiene` now fails on a stale README |
| Issue #3 fix (CI) | merged | [#10](https://github.com/rahuldawda/family-health-records/pull/10) | 8 of 8 green: [run 50529198207](https://github.com/rahuldawda/family-health-records/actions/runs/50529198207). The pseudo-locale flow now uses setprop plus a full `adb reboot` (the emulator rejects `-prop`); first clean run `QUARANTINED (issue #3): PASS`. Un-quarantine after 10 clean runs |
| 2 Sign-in, invites, lock, consent | merged, deployed | [#11](https://github.com/rahuldawda/family-health-records/pull/11) | First all-green: [run 50565142289](https://github.com/rahuldawda/family-health-records/actions/runs/50565142289). pgTAP 225; integration 110 (all pass in CI); web e2e 270 passed with 99 intended skips (release-only and chromium-only), including an axe matrix of 3 viewports x 3 locales, keyboard and CSP checks; Android flows 095, 091, 067, 085 and 078, plus the quarantined 093 (PASS). Negative proofs: N1 (commit 616382d, job 156032157177) and N2 (commit 6bdcf44, job 156037451085) fail at the intended steps, and both are reverted. Reviews: security, compliance, web-qa and android-qa approve; design approves; the owner looked at the screenshots and chose option B sizes (OD-023), built and re-reviewed before the merge. Final [run 50587110482](https://github.com/rahuldawda/family-health-records/actions/runs/50587110482): 8 of 8 green, android 17.5 min |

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
- Slice 2 follow-ups, not blocking (from the PR #11 reviews):
  - android-qa:
    - negative proofs N3 to N9;
    - a hostname for the emulator's invite origin, so links skip Android's app chooser (`10.0.2.2` can't be
      selected as an app link; this needs an E2E-only manifest change too);
    - 067: Join absent on the problem screen, and `assert-joined` after the join;
    - schedule the nightly 078 five-minute flow, which has never run;
    - a decline-only Android flow (the gap is recorded in the slice 2 acceptance contract).
  - web-qa: a real 200% zoom run, per-viewport projects, a check of the CSP headers Cloudflare actually serves,
    and more keyboard flows.
  - security:
    - L2: check which client-address header the hosted gateway sets;
    - L4: tie the app lock to the Android Keystore (v1.1, residual risk);
    - L8: decide whether consent may use any published text version or only the current one (compliance);
    - L11: the release workflow must scan the real APK and `dist/`, and set `FHR_RELEASE_GATES=1`;
    - check the screen lock again when "Sign in again" is tapped;
    - the full cache wipe on sign-out, once the offline cache exists.
  - design: R2, replace the text symbols with Material Symbols before release.
  - design (option B review, OD-023): D4, add `size.targetMain: 56` to `packages/ui/src/tokens.ts` and
    `--size-target-main`, and replace the six 56 literals on Android and the web; D6, the comments in the protected
    flows 067 and 091 still say "Calm sizes" (qa-lead).
  - CI:
    - cache the Supabase Docker images (one run hit the public registry's "Data limit exceeded");
    - "port already in use": cause most likely our ports inside the kernel's ephemeral range; fixed by reserving
      them and one bind-error retry (`scripts/ci/start-supabase.sh`); reservation confirmed on run 50585445446.
  - Issue #3: clean runs of the setprop-and-reboot design so far are PR #10 run 50529198207 and PR #11 runs
    50565142289 and later; count to 10 with no harness retries before the qa-lead decides.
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
