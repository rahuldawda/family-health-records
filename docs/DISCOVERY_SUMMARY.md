# Discovery summary (slice 0)

19 Dec 2026 · Team lead · **Status: approved by the owner on 19 Dec 2026, with every recommendation accepted** (docs/OWNER_DECISIONS.md, OD-001 to OD-021; only OD-022, the app name, is open). No application code was written.

## What was produced
| Area | Documents |
| --- | --- |
| Requirements | 82 stories (STORY-001..032, 050..099) covering all 36 MVP requirements and every cross-cutting item, with Given/When/Then criteria and test levels; [TRACEABILITY.md](stories/TRACEABILITY.md) (36 of 36 requirements traced) |
| Architecture | [ARCHITECTURE.md](ARCHITECTURE.md); ADR-001 to ADR-009 (versions checked today, with sources); [DOCUMENT_PIPELINE.md](architecture/DOCUMENT_PIPELINE.md) |
| Security | [THREAT_MODEL.md](security/THREAT_MODEL.md) (STRIDE, 29 numbered security requirements); [ADR-encryption-readiness](adr/ADR-encryption-readiness.md) (backup security, the v1.1 design) |
| Quality | [TEST_STRATEGY.md](testing/TEST_STRATEGY.md); [RELEASE_GATES.md](testing/RELEASE_GATES.md) |
| Compliance | [STORE_CHECKLIST](compliance/STORE_CHECKLIST.md), [DATA_INVENTORY](compliance/DATA_INVENTORY.md), [CONSENT](compliance/CONSENT.md). These are guidance, not legal advice |
| Clinical | [dictionary-v0.json](../packages/core/src/markers/dictionary-v0.json): 40 core markers plus 16 look-alikes, LOINC-coded, every fact cited, no reference ranges. 36 synthetic fixtures with expected values ([README](../fixtures/reports/README.md)); generation is deterministic and validated |
| Design | [tokens.md](design/tokens.md) (contrast-checked), [NAVIGATION.md](design/NAVIGATION.md), 12 mobile and 12 web specs. **Design manager approved all 14 reviews** after one round of fixes (11 blocking findings fixed); 3 wording items between mobile and web remain non-blocking ([reviews](design/reviews/)) |

How we checked: a reviewer that wrote none of the documents compared them all. It found 21 inconsistencies (4 high); all were fixed or turned into the decisions below. I re-ran the fixture validator and the determinism check, parsed the dictionary, spot-checked LOINC codes and recomputed token contrast myself.

## Key recommendations (reason · source)
1. **Everything is read on the phone; the servers only store, check membership and sign links** (no cloud AI, CLAUDE.md). ML Kit OCR and the document scanner run on-device. The Gemini Nano Prompt API is now generally available, so REQ-010 is feasible. · DOCUMENT_PIPELINE §2, §11
2. **RLS is the only security boundary, tested by pgTAP for every cell of the role matrix**, because the app key ships inside a public APK. · ADR-003, THREAT_MODEL §6.1
3. **Expo SDK 58 development builds, built locally and in CI with Gradle; no EAS.** SDK 58 targets API 36 by default, and builds stay free. · ADR-002, docs.expo.dev
4. **Signed links last 5 minutes; storage keys are random ids; buckets are private.** · ADR-004
5. **Backups are encrypted on the GitHub runner with a public key, so the runner can never decrypt them.** They go through the Supabase session pooler, because the free plan's direct connection is IPv6-only and runners are IPv4. · ADR-005, supabase.com/docs
6. **Confidence thresholds come from golden-test runs, not guesses.** Until the floors are approved, every value goes to review. · DOCUMENT_PIPELINE §9, TEST_STRATEGY §8

## Top risks
1. **Documents have no backup** (an owner decision). Losing the R2 or B2 account loses the PDFs; the values survive in the database. High · THREAT_MODEL E1 → D3
2. **Quiet repository:** GitHub turns off schedules after 60 days without activity, which would stop the keep-alive and backups together. → D2
3. **The 20-minute CI budget**, and whether Maestro supports API 36, are not verified. A slice-1 spike proves both. → D17
4. **DPDP:** we lack a reliable way to verify a parent, consent rules for managed adults, and certainty about our status as a "data fiduciary" once friends' families join. → D9
5. **Free storage runs out around year 9** (R2 + B2 = 20 GB). An alert fires at 70%.

## Decisions (all decided 19 Dec 2026: the bolded option, recorded as OD-0xx with the same number)
| # | Decision | Options (recommendation in bold) |
| --- | --- | --- |
| D1 | Monthly restore test | **C: a monthly CI round trip with a throwaway key and pass/fail output only, plus a quarterly real restore by you**; A: a restore key held in CI, with your approval per run; B: you restore by hand monthly |
| D2 | Watchdog for missed schedules | **A free Cloudflare Worker cron that pings Supabase, opens a GitHub issue and re-enables workflows (one fine-grained token)**; or rely on repository activity and a calendar reminder |
| D3 | Protection for documents (no backup) | **You export "download all my data" to an offline drive each quarter. Exporting other people's records is a scope change for you to approve**; accept the risk; replicate R2 to B2 (over the free tier around year 2) |
| D4 | Doctor Mode: leaving it | **Leaving needs the app lock; it closes after 10 minutes untouched** (the doctor still never unlocks); or leaving with no PIN |
| D5 | Store page text and pending values on Supabase | **Yes: family-wide search (REQ-012) and review from another device need it**; no: search only on the phone that read the page |
| D6 | Values that go to charts without review | **Only confident values from digital PDFs, shown as "unverified" until confirmed; accuracy floors are proposed after the first golden run and only ever raised**; or everything goes to review |
| D7 | Offline scope | **Cache the emergency card (only) of people you manage; the web caches nothing**; or own profile only, strictly |
| D8 | Distribution cap | **Limited distribution account (free, 50 devices): enough for about 15 people. Decide before friends' families join**; full account with ID verification and a one-time $25 |
| D9 | Children, managed adults, friends' families | **No accounts under 18: child profiles created by a caregiver with parent attestation and your approval. Managed adults need their recorded consent. Relatives only until an Indian privacy lawyer reviews** · CONSENT §8 |
| D10 | Owner leaving or deleting the account | **Transfer ownership first (a small new action)**; or block it while others remain |
| D11 | Can a member restore a document that someone else uploaded to the member's profile? | **No: the matrix as written (only the uploader or the owner restores)**; yes |
| D12 | Deletion timing | **Live data purged by day 23, backups gone by day 30; confirmation shown at request time with the completion date; an email only if a free sender is verified in slice 9** |
| D13 | When optimisation fails | **Store the original unmodified and labelled; the removal preview is optional and counts are always shown**; block the upload |
| D14 | App name and Android package id | **Still open (OD-022)**: needed before slice 10 and the Developer Console registration |
| D15 | "Labels" in filters (REQ-013) | **A fixed list from the system (document type, lab, doctor)**; free-text labels from users |
| D16 | Medicines | **Suggested from printed prescriptions for you to confirm, plus manual entry; handwriting is never read**; manual entry only |
| D17 | If Maestro can't drive API 36 | **Run Maestro on API 34 while building against API 36**; drop emulator UI tests from PRs |
| D18 | Test infrastructure | **Local Supabase in CI; a second free Supabase project as staging; you provide one Gemini Nano phone and one test Google account** |
| D19 | Google sign-in end-to-end test | **A stand-in provider in CI, plus a manual check by you each release** |
| D20 | Screenshots (FLAG_SECURE) | **Blocked on record screens; the visit summary is the way to share**; allowed |
| D21 | Activity log retention | **12 months**; keep forever |

## What happens next
Decisions are recorded and the documents updated. Next: the discovery documents go to GitHub as the first pull request (Part 2, step 1), then slice 1, the walking skeleton.

---

# Part 2: what you set up before slice 1

Agents never create accounts, type credentials or add secrets, so these steps are yours. Store
every password and key in your password manager, never in the repository or a chat. Facts below
were read on 19 Dec 2026 (sources in ADR-001 to ADR-009). Dashboards change: if a menu name
differs, tell me what you see. Slice 1 runs mostly against local services, so **step 1 is
needed first**. Steps 2 to 7 can follow during slice 1.

**Generating random secrets:** for `JOB_SECRET` and `WATCHDOG_SECRET`, generate a 40-character
random string in your password manager. Copy the same value to each place that lists it.

## 1. GitHub repository (needed first)
1. Create a **public** repository (CLAUDE.md assumes public) with no README. Tell me its URL, and I add it as `origin` and push from a branch.
2. **Ruleset for `main`:** Settings → Rules → Rulesets → New branch ruleset. Name it `protect-main`, set Enforcement to Active, and target the default branch. Tick:
   - Restrict deletions
   - Block force pushes
   - Require a pull request before merging, with 0 approvals (you don't review code; the checks are the gate)
   - Require status checks to pass

   Add the checks after the first CI run of slice 1, which creates them: `lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`. Leave the bypass list empty.
   The docs we read describe rulesets for Team and Enterprise plans and don't state free personal accounts. If the menu is missing, tell me, and we use classic branch protection instead.
3. **Secret scanning push protection:** Settings → Advanced Security → enable Secret Protection, then Push protection. It is off by default at repository level (docs.github.com, secret scanning).
4. **Environments:** Settings → Environments → New environment:
   - `ops` and `preview`: Deployment branches = Selected, `main`. No reviewers.
   - `production`: Required reviewers = you. Deployment branches = `main` and tags `v*`.
5. **Variables:** Settings → Secrets and variables → Actions → Variables. The values come from the later steps:
   - `SUPABASE_URL`, `SUPABASE_PROJECT_REF`, `SUPABASE_PUBLISHABLE_KEY`, `GOOGLE_WEB_CLIENT_ID`
   - `R2_ACCOUNT_ID`, `R2_BUCKET`, `B2_DOCS_BUCKET`, `B2_BACKUP_BUCKET`, `B2_S3_ENDPOINT`, `B2_REGION`
   - `BACKUP_AGE_RECIPIENTS`, `CLOUDFLARE_ACCOUNT_ID`, `PAGES_PROJECT_NAME`

## 2. Supabase project in Mumbai
1. supabase.com → New project. Choose a Free organisation. For region, choose **South Asia (Mumbai), `ap-south-1`**: the region can't be changed after creation. Generate a strong database password and store it.
2. The **project ref** is in the project URL. Use it for `SUPABASE_PROJECT_REF`, and `https://<ref>.supabase.co` for `SUPABASE_URL`.
3. Project Settings → API Keys: copy the **publishable** key (`sb_publishable_…`) to `SUPABASE_PUBLISHABLE_KEY`. It is safe to publish. Never copy the secret key (`sb_secret_…`) anywhere.
4. Connect → **Session pooler** connection string (IPv4), with the password filled in → GitHub env `ops` secret `SUPABASE_DB_POOLER_URL`.
5. The database password → env `production` secret `SUPABASE_DB_PASSWORD`. Account → Access Tokens → new token → env `production` secret `SUPABASE_ACCESS_TOKEN`.
6. Edge Functions → Secrets, added as you finish each step:
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
   - `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY`, `B2_DOCS_BUCKET`, `B2_S3_ENDPOINT`, `B2_REGION`
   - `JOB_SECRET`, `WATCHDOG_SECRET`, `GOOGLE_WEB_CLIENT_ID`
7. Set up billing alerts as your decision allows, even on Free.

## 3. Cloudflare R2 bucket and Pages project
1. Create a free Cloudflare account, then open R2 object storage. Whether R2 asks for a card wasn't verified; your decision allows one, with billing alerts.
2. Create bucket: name `fhr-documents` (or your choice; use the same name for `R2_BUCKET`), location hint **Asia-Pacific (apac)**. Public access stays off. Copy the **Account ID** to `R2_ACCOUNT_ID` and `CLOUDFLARE_ACCOUNT_ID`.
3. R2 → Manage API tokens, two tokens (each secret is shown once):
   - **Object Read & Write**, this bucket only → Supabase secrets `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`.
   - ~~**Object Read only**, this bucket only → GitHub env `ops` secrets `R2_USAGE_ACCESS_KEY_ID` and `R2_USAGE_SECRET_ACCESS_KEY`.~~ **On hold (security review of slice 1, 19 Dec 2026): don't create this yet.** An Object Read token can download every document, and GitHub must never hold one (ADR-encryption-readiness B8). The usage job will measure R2 another way; the team lead gives you the new step.
4. **Pages:** Workers & Pages → Create → Pages → Direct Upload. Use the project name `fhr-web` for `PAGES_PROJECT_NAME`, and upload a one-line `index.html` as a placeholder.
5. My Profile → API Tokens → Create custom token with permission Account · Cloudflare Pages · Edit, for this account only. Add it as secret `CLOUDFLARE_API_TOKEN` in **both** `preview` and `production`.

## 4. Backblaze B2: two buckets
1. Create a Backblaze account and choose the data region at sign-up (its options weren't verified; the compliance review asks you to note which region you pick). B2 bucket names are, as far as I know, shared across all Backblaze customers (not verified today), so if `documents-overflow` or `db-backups` is taken, add a prefix such as `fhr-` and tell me the names.
2. Create the bucket **documents-overflow**: Private, with default encryption on (SSE-B2) → `B2_DOCS_BUCKET`.
3. Create the bucket **db-backups**: Private, with default encryption on. Lifecycle settings → custom rule, prefix empty: `daysFromUploadingToHiding = 5`, `daysFromHidingToDeleting = 1` → `B2_BACKUP_BUCKET`. Leave Object Lock off until D1 and the security review settle it.
4. Copy the bucket's S3 endpoint (e.g. `s3.<region>.backblazeb2.com`) to `B2_S3_ENDPOINT`, and its region part to `B2_REGION`.
5. Application Keys → Add a New Application Key. Make three:
   - **documents-overflow**, Read and Write → Supabase secrets `B2_DOCS_KEY_ID` and `B2_DOCS_APPLICATION_KEY`.
   - **db-backups**, with exactly the capabilities `listBuckets`, `listFiles` and `writeFiles` (no read, no delete) → env `ops` secrets `B2_BACKUP_KEY_ID` and `B2_BACKUP_APPLICATION_KEY`. **On hold (security review of slice 1, 19 Dec 2026): don't create this yet.** The console may offer only "Read and Write", which can also delete every backup. The team lead gives you a checked B2 command-line command that makes the narrow key. Never fall back to Read and Write.
   - ~~**All buckets**, Read Only → env `ops` secrets `B2_USAGE_KEY_ID` and `B2_USAGE_APPLICATION_KEY`.~~ **On hold (security review of slice 1, 19 Dec 2026): don't create this yet.** "Read Only" includes reading every document in `documents-overflow`. It is replaced by list-only keys, which the team lead gives you as commands.
6. **Backup key pair:** install `age` from its official releases page (github.com/FiloSottile/age), version 1.4.0 or later. On one of your **offline drives, outside any project or git folder**, run `age-keygen -o fhr-backup-key.txt`, then protect it with a passphrase: `age -p fhr-backup-key.txt > fhr-backup-key.txt.age` (keep the passphrase in your password manager) and delete the plain file (ADR-encryption-readiness B2). Copy the protected file to your second offline drive; it is the only way to read a backup. Copy the printed **public** key (`age1…`) to `BACKUP_AGE_RECIPIENTS`. The repository refuses files with these names, and CI fails if a secret key appears in it.

## 5. Google OAuth client
1. console.cloud.google.com → new project. Google Auth Platform → Branding/Audience: External, the working app name, no logo (a logo triggers brand verification), and scopes `openid`, `email`, `profile` only.
2. Keep it in **Testing** and add each family member's Google account as a test user (100 at most). Google's help page says apps asking only for basic scopes skip the 7-day expiry.
3. Clients → Create client → **Web application**. Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. The client ID goes to the GitHub variable and the Supabase secret `GOOGLE_WEB_CLIENT_ID`. The client secret goes **only** into Supabase → Authentication → Providers → Google.
4. The Android client needs the package name (D14) and the SHA-1 of each signing key. We create it together in slice 2. In Supabase, the client IDs are then entered comma-separated, with the Web client first.

## 6. Android Developer Console: limited distribution account
1. Use a Google account with 2-Step Verification and a Google payments profile. Open the Android Developer Console (android.google.com/developerconsole) and choose a **limited distribution** account (free, up to 50 devices, no ID needed). Give a contact email; it will also be the grievance contact unless you name another.
2. Registering the package (name plus the release key's SHA-256) waits for D14 and the release key. The setup help page wasn't read today, so we re-check the steps then.

## Later (before the first release, not slice 1)
- **Release key:** `keytool -genkeypair -v -keystore fhr-release.jks -alias fhr -keyalg RSA -keysize 4096 -validity 10000`. Keep two offline copies; losing it forces everyone to reinstall. Env `production` secrets: `ANDROID_KEYSTORE_BASE64` (the file, base64-encoded), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- **Watchdog (D2, approved), needed in slice 1:** a Cloudflare Worker with secrets `WATCHDOG_SECRET` and `GITHUB_WATCHDOG_TOKEN`. The token is fine-grained, for this repository, with Issues write and Actions write.
