# Production setup checklist (owner)

Written 22 Dec 2026 by devops-release, for the family test of v1. Budget rule: strictly $0 a month (CLAUDE.md).
For the first release follow docs/OWNER_RELEASE_SETUP.md (23 Dec 2026, with the Windows commands); this is the longer background, corrected to agree with it on 23 Dec 2026. The detail behind each step (click paths, long tables) is in docs/OWNER_SETUP.md; the
jobs are described in docs/CI.md ("Deploy: deploy-backend.yml", "Scheduled operations").

You do every step that creates an account, types a credential or changes an account setting. Agents never do.
Keep every password and key in your password manager. Never paste a secret into a chat, issue or file.
Every step has three parts: **You** (what you do), **Then** (what CI or our scripts do), **Check** (how you know).
`[optional]` means the family test works without it.

## What I could and could not verify (read first)
Official pages read on **22 Dec 2026**: developer.android.com (limited distribution account and package registration), cited in step 10.
The hosts `supabase.com`, `developers.cloudflare.com`, `www.backblaze.com` and `docs.github.com` were **not reachable** from the
writing session. So every Supabase, Cloudflare, Backblaze and GitHub limit, price, quota or menu label below is written as
"check at <URL>", never as a number. Menu labels carried over from docs/OWNER_SETUP.md are marked *unverified* there; if a
screen looks different, tell the team lead what you see.

**Not built yet, so some steps cannot be completed today** (docs/CI.md "Not here yet", ADR-009):
- `deploy-web.yml` and `release.yml` now exist (branch `ci/release-and-deploy`; this file assumes it is merged). Both stay idle until you set what steps 6, 8 and 10 list. The package id is `in.rahuldawda.familyhealth` (OD-043, set in `apps/mobile/package-id.ts`); the release workflow **refuses to sign** an APK with any other id.
- **No email is sent after an account is deleted** (OD-033, option A): the app shows the completion date, and you send a follow-up message by hand. Step 12.
- `consent_text_versions` is **empty on hosted** until the final consent texts are published; until then nobody can join, you included (`consent_missing`, backend/supabase/README.md). Step 13a publishes them with `backend/supabase/scripts/publish-consent-texts.ts`, but hold the privacy text until two promised features exist (contact line, asking again after a change) (docs/STATUS.md item 3).

## Order at a glance
1 GitHub settings, 2 Supabase project, 3 Google sign-in, 4 function secrets, 5 deploy migrations and functions, 6 Cloudflare Pages (web), 7 R2 and B2 buckets, 8 GitHub variables and secrets, 9 keep-alive and backup jobs (with the watchdog), 10 Android signing key and release APK, 11 Android Developer Console, 12 follow-up after a deletion, 13 first owner.

---

## 1. GitHub repository settings
- **You:** Settings, Rules, Rulesets, `protect-main`: require the eight checks `lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`. Settings, Environments: confirm `ops`, `preview`, `production` exist. In `production`: Required reviewers = you; Deployment branches = `main` only; untick "Allow administrators to bypass". Settings, Code security: leave CodeQL "default setup" OFF (docs/CI.md).
- **Then:** nothing merges unless the eight checks are green; only `main` can reach `production`; each deploy waits for you.
- **Check:** a PR shows the eight required checks. A deploy run shows "Waiting for review".

## 2. Supabase project (free plan, Mumbai)
- **You:** supabase.com, create an organisation and a new project. Pick the **free plan** and a **Mumbai (ap-south-1) region** (already chosen: "Supabase project in Mumbai", docs/OWNER_SETUP.md checklist; if the project exists, skip creation). Choose a long database password and store it in your password manager. Do not add a card or upgrade. Free-plan limits (database size, pausing after inactivity, Edge Function limits, project count): **check at https://supabase.com/docs/guides/platform/billing-on-supabase and https://supabase.com/pricing** (not reachable when this was written). Then note the **Project ID** (20 letters), the URL `https://<ref>.supabase.co`, and the **publishable key** (`sb_publishable_...`) from Project Settings, API Keys. Never copy the `sb_secret_...` key anywhere.
- **Then:** nothing yet. The ref, URL and publishable key become GitHub variables in step 8.
- **Check:** `https://<ref>.supabase.co` answers (any HTTP status). Dashboard says the region you chose.
- **Match the Postgres version:** Project Settings, Infrastructure shows the major version. `PG_MAJOR` in `backup.yml` and `restore-test.yml` (default 17) and the `postgres:17` image in `restore-test.yml` must equal it. If it differs, tell the team lead.

## 3. Google sign-in (the only provider)
- **You:** console.cloud.google.com, new project, Google Auth Platform: External, working app name, no logo, scopes `openid` `email` `profile` only; keep in **Testing** and add each family member's Google account as a test user. Test-user cap and token expiry in Testing mode: **check in Google's Cloud Console help, https://support.google.com/cloud** (not read). Clients, Create client, **Web application**, two authorised redirect URIs: `https://<ref>.supabase.co/auth/v1/callback` and the web address from step 6 **with** a trailing slash (the web app sends that for its own sign-in, `apps/web/src/google-redirect.ts`). Keep the web client ID and its secret (`GOCSPX-...`). In Supabase, Authentication, Sign In / Providers, Google: on; paste the client ID and secret (the secret goes only here). An Android client (package name plus the signing key's certificate fingerprint; use SHA-1 if the form asks for SHA-1, not verified; then add its ID after the web ID in Supabase's Google "Client IDs") (package name `in.rahuldawda.familyhealth`, not the test build's `dev.fhr.app`) is made once step 10 has given you the key; it is slice 2 work (OWNER_SETUP section 4).
- **Hosted Auth settings, release gate G26 (docs/STATUS.md item 2c):** sign-ups allowed; Email, Phone and Anonymous OFF; the **Before User Created hook ON**, pointing at `public.hook_before_user_created` (the hook exists only after step 5); Google the only provider, with "Skip nonce checks" and "Allow users without an email" OFF; manual linking OFF. Keep a dated note with screenshots (no keys) for the security engineer.
- **Then:** the hook is the invite-only gate; `prepare-invite` and `redeem-invite` verify Google ID tokens themselves.
- **Check:** after step 13, the owner signs in with Google. A Google account that was never invited is refused.

## 4. Supabase Edge Function secrets
- **You:** Dashboard, Edge Functions, Secrets (or `supabase secrets set NAME=value --project-ref <ref>`). Set exactly these now. Generate random values yourself (`openssl rand -hex 32` or your password manager).

| Name | Value | Needed for the family test |
| --- | --- | --- |
| `JOB_SECRET` | 40+ random characters; same value as the GitHub `ops` secret | yes (keep-alive, purge, heartbeats) |
| `WATCHDOG_SECRET` | random; same value as the Worker secret (step 9) | yes if you run the watchdog; set it anyway |
| `RATE_LIMIT_HMAC_KEY` | 64 hex characters, only in Supabase | yes (joining answers 503 without it) |
| `WEB_ORIGIN` | the web address from step 6, `https`, no trailing slash | yes (`create-invite` answers 500 without it) |
| `GOOGLE_WEB_CLIENT_ID` | the web client ID from step 3 | yes |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | from step 7 | yes (uploads and downloads answer 503 without them) |
| `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY`, `B2_DOCS_BUCKET`, `B2_S3_ENDPOINT`, `B2_REGION` | from step 7 | yes (the functions refuse to run on a guess) |
| `R2_ROUTING_THRESHOLD_BYTES` | `9000000000`, typed exactly; at most 10000000000 | yes |
| `B2_TOMBSTONE_BUCKET`, `B2_TOMBSTONE_KEY_ID`, `B2_TOMBSTONE_APPLICATION_KEY` | `db-backups` plus a `writeFiles`-only key limited to the `tombstones/` prefix (OWNER_SETUP section 1, capability names UNVERIFIED) | needed before any account deletion completes; optional for a test with no deletions |
| `MAX_UPLOAD_BYTES` | optional cap in bytes | optional |

- **Then:** the Edge Functions read them at run time. No storage key ever goes into GitHub.
- **Check:** after step 5, `node ops/deploy-smoke.ts` (run by the deploy job) prints `ok`. Uploading a file in step 13 works.

## 5. Apply the migrations and deploy the Edge Functions
- **You:** in GitHub, Settings, Environments, `production`: add secrets `SUPABASE_DB_PASSWORD` (the password from step 2) and `SUPABASE_ACCESS_TOKEN` (supabase.com, Account, Access Tokens, a **scoped** token for this project with only `project_admin_read`, `database_pooling_config_read`, `edge_functions_read`, `edge_functions_write`; match labels by meaning; set a calendar reminder for its expiry date). Then Settings, Secrets and variables, Actions, Variables: `SUPABASE_PROJECT_REF` (the bare 20-letter ref) and `SUPABASE_PUBLISHABLE_KEY`. Then Actions, `deploy-backend`, Run workflow on **`main`**, and approve under Review deployments, production. Check the run's branch reads `main` before approving.
- **Then:** `deploy-backend.yml` links the project, runs `supabase db push --remote`, `supabase functions deploy --use-api`, then `node ops/deploy-smoke.ts`. It runs again on any merge to `main` that touches `backend/supabase/**`. It never pushes `config.toml`, so the Auth settings in step 3 stay manual.
- **Check:** the run is green and the smoke step prints `ok`. Dashboard, Database, Migrations lists the latest migration; Edge Functions lists the functions in `backend/supabase/config.toml`.

## 6. Cloudflare Pages (web app)
- **You:** dash.cloudflare.com, create a free account (Pages free-plan limits: **check at https://developers.cloudflare.com/pages/platform/limits/**, the URL ADR-009 cites; not re-read). Create the project from your machine, **not** as a dashboard upload (which offers no way to set the production branch): `npx wrangler@4.176.2 login`, then `npx wrangler@4.176.2 pages project create fhr-web --production-branch main` (the workflow deploys production with `--branch main` and previews with `--branch preview`). The address it prints (`https://<project>.pages.dev`, possibly with extra letters) is `WEB_ORIGIN` in step 4. Then: My Profile, API Tokens, Create Token, Custom, permission Account / Cloudflare Pages / Edit, this account only. In GitHub: environment **`production` only**, secret `CLOUDFLARE_API_TOKEN` (do not put it in `preview`: a Pages token cannot be limited to previews, so a token there could also deploy production without your approval); repository variables `PAGES_PROJECT_NAME` (`fhr-web`), `CLOUDFLARE_ACCOUNT_ID` (your account ID, from the Cloudflare dashboard), `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `GOOGLE_WEB_CLIENT_ID`, `VITE_STORAGE_ORIGINS` (the two exact storage origins, space separated: `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com https://s3.<B2_REGION>.backblazeb2.com`), and `WEB_ORIGIN`. These variables are public values; none is a secret.
- **Then:** `deploy-web.yml` (Actions, deploy-web, Run workflow from `main`, choose `target`). **Manual only: there is no push trigger**, so a merge never deploys the web app. Every run waits for your approval in environment `production`. It builds the production web app from the variables above (it fails with a message if one is missing, if a test build flag is set, if a dotenv file is in an app folder, or if the build holds a test switch), then uploads it: `preview` goes to the project's `preview` branch, `production` to its production branch. The build job has no secret; the deploy job runs `wrangler` 4.176.2 installed with `npm ci --ignore-scripts` from the committed lockfile `deploy/wrangler/package-lock.json`, and the token is visible to the upload step only. Until `PAGES_PROJECT_NAME` and `CLOUDFLARE_ACCOUNT_ID` exist the run fails before building and names them; without the token it ends green with "Not deployed". The security headers and CSP come from the build itself (`dist/_headers`).
- **Check:** Actions, deploy-web, Run workflow, target `production`, approve. The run summary says "Deployed ... to Pages project fhr-web". Open the address: the sign-in screen loads and the browser console shows no CSP violations. `curl -I <address>` shows `Content-Security-Policy`.

## 7. Cloudflare R2 and Backblaze B2 buckets, keys and CORS
Free-tier amounts: **check at https://developers.cloudflare.com/r2/pricing/ and https://www.backblaze.com/cloud-storage/pricing** (ADR-004 quoted 10 GB on each on 19 Dec 2026; not re-read today). Do not add a paid feature. Card on file is allowed with billing alerts (owner decision); set the alerts if the provider offers them.
- **R2 (documents):** R2 object storage, create bucket `fhr-documents-eu`, location hint **Western Europe** (a hint, not a guarantee; do **not** choose "Specify jurisdiction", the app cannot reach such a bucket), public access OFF (no r2.dev URL). Manage API tokens, Create, **Object Read & Write**, this bucket only; copy the key id and secret straight away. Account ID is on the R2 overview. Goes into step 4 only.
- **B2 region:** choose a **European** region when the account is created (it cannot be changed later); a region starting `us-` is wrong.
- **B2 (overflow documents):** create bucket `documents-overflow`, Private, default encryption on. Application Keys, new key, this bucket only, Read and Write; copy both values. **Then set the bucket to "Keep only the last version of the file"** (Lifecycle Settings), or deleted reports stay there; steps and warning in docs/OWNER_SETUP.md, "Backblaze: keep only the last version". Never put a number in `daysFromUploadingToHiding` on this bucket: it would delete live reports. Endpoint (`s3.<region>.backblazeb2.com`) and region are on the bucket page. Goes into step 4 only.
- **B2 (backups):** create bucket `db-backups`, Private, default encryption on. Make the narrow keys (backup: `listFiles,writeFiles` on `db-backups`; usage: `listFiles` only, on both B2 buckets; tombstones: `writeFiles` on `db-backups` under `tombstones/`) and the **two** lifecycle rules (`db-`: hide 5 days after upload, delete 1 day after hiding; `tombstones/`: hide after 30, delete 1 after) with the `b2` command lines in docs/OWNER_RELEASE_SETUP.md group 2. One rule with an empty prefix would delete the deletion markers after 6 days.
- **CORS** (needed for web uploads; the Android app is not subject to it). Allowed origin is exactly your `WEB_ORIGIN` (no `*`), methods `PUT` and `GET`, header `content-type`, max age 3600. Ready-to-paste JSON for R2 (dashboard, bucket, Settings, CORS Policy) and B2 (CLI `b2 bucket update`) is in docs/OWNER_SETUP.md section 1a. The R2 shape was checked on 22 Dec 2026 against the Cloudflare docs repository; the B2 operation names `s3_put` and `s3_get` are **UNVERIFIED**.
- **Then:** the functions presign 300-second links; R2 is used until about 9 GB, then B2 (ADR-004).
- **Check:** from the web app, upload a small synthetic PDF and open it. A browser console message "blocked by CORS policy" means the origin or header in the rule does not match. Both document buckets show no public URL.

**Record the actual regions here when you create the buckets** (the privacy text says "outside India, in Europe" for both; if either is elsewhere, tell the team lead before the text is published): R2 bucket region: Western Europe, read from its Settings page by the owner on 1 Jan 2027 (`fhr-documents-eu`; the first bucket, `fhr-documents`, was made in Asia-Pacific on 19 Dec 2026 and is not used: a bucket keeps its place, and Cloudflare gives a bucket made again under the same name the old place, https://developers.cloudflare.com/r2/reference/data-location/, 1 Jan 2027); B2 bucket region: ______; date: ______.

## 8. GitHub repository variables and secrets (exact names)
Add with Settings, Secrets and variables, Actions, or `gh variable set NAME` / `gh secret set NAME --env <env>` (each prompts for the value, hidden). Variables are **repository** variables, not environment variables (the jobs' `if:` reads them before the environment attaches).

**Repository variables read by workflows today:**
`SUPABASE_URL`, `SUPABASE_PROJECT_REF`, `SUPABASE_PUBLISHABLE_KEY`, `B2_S3_ENDPOINT` (with `https://`), `B2_REGION`, `B2_BACKUP_BUCKET`, `B2_DOCS_BUCKET`, `BACKUP_AGE_RECIPIENTS` (the Backblaze ones come from `node ops/setup/backblaze.mjs`). Only the daily usage check reads `R2_ACCOUNT_ID`, `R2_BUCKET` and the optional `R2_PUBLIC_BASE_URL`: **do not set these yet** (below).
**Read by `deploy-web.yml` and `release.yml`:** `GOOGLE_WEB_CLIENT_ID`, `CLOUDFLARE_ACCOUNT_ID`, `PAGES_PROJECT_NAME`, `VITE_STORAGE_ORIGINS`, `WEB_ORIGIN` (new name: the https address of the web app, also baked into the Android app; the same text as the function secret `WEB_ORIGIN`). `deploy-web.yml` also reads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`; `release.yml` reads those two, `WEB_ORIGIN` and `GOOGLE_WEB_CLIENT_ID`.

**Repository secrets, read by `deploy-web.yml` and `release.yml`:** `PRIVACY_CONTACT_NAME`, `PRIVACY_CONTACT_EMAIL` (your grievance contact, OD-029; secrets so that the public build logs mask them). **Anyone on the internet can read both in the web app and the APK, from the moment the build runs, before you approve the deploy, and a copied APK keeps them. Use an address you are happy to publish.** Both workflows stop and name any value that is missing.
**Secrets, environment `ops` (jobs run from `main` only):**
`JOB_SECRET`, `SUPABASE_DB_POOLER_URL`, `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`, `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`, `R2_USAGE_ACCESS_KEY_ID`, `R2_USAGE_SECRET_ACCESS_KEY`.
**Secrets, environment `production`, read today:** `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`.
**Secret, environment `production` only, read by `deploy-web.yml`:** `CLOUDFLARE_API_TOKEN`. **Secrets, `production`, read by `release.yml`:** `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
**Cloudflare Worker (not GitHub):** secrets `WATCHDOG_SECRET`, `GITHUB_WATCHDOG_TOKEN`; variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `GITHUB_REPO`.
`ci.yml` reads no secret; CI needs nothing from you (docs/CI.md).

Which workflow starts when (the `if:` lines in the workflow files): keep-alive and purge need `SUPABASE_URL`; backup needs `SUPABASE_URL`, `B2_S3_ENDPOINT` and `BACKUP_AGE_RECIPIENTS`; restore-test needs `SUPABASE_URL` and `B2_S3_ENDPOINT`; usage needs `SUPABASE_URL` and `B2_S3_ENDPOINT` (its R2 steps also `R2_ACCOUNT_ID`). A job with a missing variable is skipped, not failed.
**Do not set `R2_ACCOUNT_ID`, `R2_BUCKET` or the `R2_USAGE_*` secrets.** An R2 read key could download every document, so the storage-size part of the daily `usage` job stays off and R2 is not checked for public access (the job warns about both); its Backblaze checks (private buckets, deleted files gone) still run with the `B2_USAGE_*` keys (set the variable `B2_DOCS_BUCKET` only if your bucket is not named `documents-overflow`). (Release gate G19 then needs your written waiver in docs/OWNER_DECISIONS.md). Do set `B2_USAGE_KEY_ID` and `B2_USAGE_APPLICATION_KEY`: the list-only B2 key, which the monthly restore test needs.
Never create: a key that can decrypt a dump, a document key in GitHub, a service-role key in GitHub.
- **Check:** `gh variable list` and `gh secret list --env ops` show the names (never values).

## 9. Keep-alive, backups, restore test, purge, watchdog
- **Keep-alive** (`keep-alive.yml`, 03:17 UTC daily). **You:** step 5 done, `SUPABASE_URL` variable, `JOB_SECRET` in Supabase and in `ops`. **Then:** it calls `rpc/ping` and the `ops-heartbeat` function. **Check:** Actions, keep-alive, Run workflow once; green, summary prints `ok`.
- **Backups** (`backup.yml`, 02:05 UTC daily; `[optional]` for a first family test, **required before real family data is loaded**). **You:** on an offline drive, outside any git folder, make the age key (`age-keygen`, passphrase-protect, two offline copies; OWNER_SETUP section 6); put the **public** `age1...` key in `BACKUP_AGE_RECIPIENTS`; set `B2_BACKUP_BUCKET`, `B2_S3_ENDPOINT`, `B2_REGION`; `SUPABASE_DB_POOLER_URL` (Supabase, Connect, **Session pooler** string with your password) and a Backblaze key for `db-backups` that can only list and write, into `ops` (the `b2 key create` line is in docs/OWNER_RELEASE_SETUP.md group 2; the console may offer only Read and Write). **Then:** `pg_dump`, encrypt with age to your public key, upload `db-YYYY-MM-DD.dump.age`; 7 days kept by the lifecycle rule. **Check:** Run workflow once; `db-backups` shows today's file. The hosted-pooler run has **not been done yet** (docs/CI.md), so record the first result. Free-tier use of the pooler and Actions minutes: check at https://supabase.com/docs (connection pooling) and https://docs.github.com/en/billing (Actions minutes on public repositories); I did not verify either.
- **Restore test** (`restore-test.yml`, 1st of each month 04:41 UTC; `[optional]` for week one). Needs the `B2_USAGE_*` keys (list only) and one finished backup. It restores a fresh dump into a throwaway database and compares the tables and row counts (the app's tables and the two sign-in tables) with the live one; then it checks that the newest stored dump is under 2 days old and not implausibly small, and that none is older than 7 days. **Check:** Run workflow once: `PASS` (on `FAIL` it may name the tables that differ, nothing else). Quarterly, restore one real dump by hand with docs/ops/RESTORE.md.
- **Purge** (`purge.yml`, 04:27 UTC; must stay after the backup). Needs `JOB_SECRET`. **Check:** Run workflow once, green.
- **Missed-run detection (ADR-005, OD-002).** GitHub disables scheduled workflows in a public repository after 60 days without repository activity (https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows, quoted in ADR-005; not re-read today). Design: every job posts a heartbeat; a free Cloudflare Worker (`ops/watchdog/`, 05:30 UTC) pings Supabase, asks `ops-status` which job is late (36 hours; 35 days for the restore test), opens a GitHub issue `Late job: <job>` and re-enables a disabled workflow. **You (`[optional]` for the family test, **recommended**):** Cloudflare, Workers & Pages, create Worker `fhr-watchdog` (the team lead gives the deploy command; `ops/watchdog/wrangler.toml` holds no account id), set its secrets and variables listed in step 8. The `GITHUB_WATCHDOG_TOKEN` is a fine-grained token for this repository only, Issues read/write and Actions read/write, with an expiry date and a calendar reminder. **Check:** stop one job for two days (or ask the team lead to test with a stale heartbeat) and see the issue appear.

## 10. Android signing key and the release APK
- **You (once):** make the release key on your own machine, never in the repository: `keytool -genkeypair -v -keystore fhr-release.jks -alias fhr -keyalg RSA -keysize 4096 -validity 10000` (needs a JDK; OWNER_SETUP section 6). Keep **two offline copies and the passwords in your password manager**. Losing it forces every family member to uninstall and reinstall (ADR-009). Print the certificate SHA-256 for step 11: `keytool -list -v -keystore fhr-release.jks -alias fhr`. Make the base64 text of the keystore on your machine (PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("fhr-release.jks"))`) and add the four secrets to environment `production`, each by prompt: `gh secret set ANDROID_KEYSTORE_BASE64 --env production`, then `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`fhr`), `ANDROID_KEY_PASSWORD`. Never paste them in a chat. In environment `production`, **Deployment branches and tags** must be **Selected branches only: `main`**, and nothing else (no tag pattern, no other branch). This is your setting; I cannot change it, and the signing job relies on it. Repository variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `WEB_ORIGIN`, `GOOGLE_WEB_CLIENT_ID` and repository secrets `PRIVACY_CONTACT_NAME`, `PRIVACY_CONTACT_EMAIL` must exist (step 8).
- **Decided (OD-043):** the app name is Family Health Records and the package id is `in.rahuldawda.familyhealth`. It is fixed forever once signed and registered. It is written once, in `apps/mobile/package-id.ts`; the release workflow **stops with an error** if the APK has any other id.
- **You (each release):** Actions, release, Run workflow, branch `main`, with a version such as `0.1.0`. There is no tag trigger. The `sign` job waits for your approval in `production`.
- **Then (`release.yml`, three jobs):** (1) `build` has **no environment and no signing secret**, runs only for you and only from `main`, restores no cache, fails if a dotenv file is in an app folder or a test flag is set, checks the PDFium pin, builds the release APK for arm64-v8a, armeabi-v7a and x86_64 with the production values, sets `versionCode = MAJOR*10000 + MINOR*100 + PATCH` and `versionName`, and fails unless: the package id is the one in `apps/mobile/package-id.ts`; the APK says the expected version; target SDK 36 and only allowed permissions; **no cleartext at all** (`check:apk`, strict release mode); no test switch anywhere in the APK (the dist scan, run two ways); the pinned PDFium on every shipped ABI; 16 KB alignment. It uploads the still debug-signed APK and records its SHA-256. (2) `sign` is the **only job with your keystore secrets**. It runs no pnpm, Gradle or install step and checks out no code: it downloads the artifact, checks the SHA-256, signs with `apksigner` (key file deleted at the end; passwords reach `apksigner` through the environment), and verifies one signer, not the debug key, the version, and alignment. It uploads the APK, `SHA256SUMS` and a CycloneDX SBOM (kept 30 days). (3) `draft-release` has `contents: write` and no secret: it creates a **draft** release `vX.Y.Z` pointing at the commit; the tag is created by GitHub when you publish. Nothing publishes by itself.
- **You (publish):** open the draft (Releases), compare the APK's SHA-256 with `SHA256SUMS`, then press Publish yourself. Agents never do.
- **Check:** the SHA-256 in the run summary equals `SHA256SUMS`; `apksigner verify --print-certs` on your computer shows the certificate SHA-256 you will register in step 11; install on your phone ("allow installs from this browser" once), sign in.
- **Not yet verified (first run is the proof):** the signing step (apksigner replacing the template's debug signature) and the `sed` that sets the version in the generated `build.gradle` have not run on a runner; the job reads the result back from the APK and fails if it is wrong. The third-party licence notices (docs/CI.md "Not here yet") are still open.

## 11. Android Developer Console (limited distribution account) `[optional]` for the family test
Read 22 Dec 2026 at https://developer.android.com/developer-verification/guides/limited-distribution and https://developer.android.com/developer-verification/guides/android-developer-console.
- **You:** sign up at https://android.google.com/developerconsole/developers with a Google Account that has **2-Step Verification on**; link a Google payments profile, give a contact email. The page says the limited distribution account is **free**, needs **no government ID**, and can share apps with **up to 50 devices** the users have explicitly authorised (QR code or link handshake). Enforcement dates quoted there: from 30 Sep 2026 in Brazil, Indonesia, Singapore and Thailand; no India date was on the page. Packages page: enter the package name, add the **SHA-256 fingerprint** of the release key (status becomes "In review"); for an existing package, sign an APK with the key and upload it with the console's challenge snippet; you get an email and the status reads "Registered".
- **Then:** nothing in CI. The device cap is the limit to watch for "friends' families" (OD-008; ADR-009 notes a full account costs a one-time fee, **check the current fee at https://developer.android.com/developer-verification/guides/full-distribution**; do not buy it).
- **Check:** the Packages page shows "Registered".

## 12. After an account deletion: your follow-up message (no email is built)
- **Decision (OD-012, OD-033 option A):** the app and web show the completion date when the person asks. No email is sent, and no sender, SMTP setting or code exists for one. Decide again before any store release.
- **You:** after the date has passed, send the person a short message by hand to say it is done.
- **Check:** deleting a test account shows the date in the app. No email is expected.

## 13. Publish the consent texts, then the first owner (bootstrap)
Steps 2 to 7 must be done first. Without a published privacy notice and family-visibility text every join answers `consent_missing`, you included.

### 13a. Fill in the five owner details, then publish the texts
**STOP. Do not run `--apply` yet (compliance, 23 Dec 2026).** The privacy and family texts promise things that are not true today. The script now refuses `--apply` until each text version has a committed compliance sign-off (`docs/compliance/consent-signoffs.txt`); only the disclaimer (`disclaimer-ca2e694a`, 23 Dec 2026) has one. The release workflow and a production web deploy refuse the same way, and they need a line for **every** version in `CONSENT_VERSIONS`, the managed-adult and parental texts included (docs/CI.md, "Compliance sign-off gates"). A web preview still deploys and lists what is not signed off in its job summary. Each row below must be built, or the words changed (a new version), before a sign-off. Once a person has agreed, that wording cannot be edited.

| Open | What the text says | What is true on 23 Dec |
| --- | --- | --- |
| 1 | We ask you to agree again before a change | Not built (STORY-110) |
| 2 | Your contact name and email are shown in the app | Not built (STORY-109) |
| 3 | Blank, graph and summary pages are removed | No page is removed: the thresholds are not set (STORY-007) |
| 4 | Test results are read from the reports | Values are not saved yet (STORY-108) |
| 5 | Gemini Nano helps on some phones | Not built; v1.1 |
| 6 | Deleted reports stay in the Trash for 30 days | The app cannot delete a report or show a Trash |
| 7 | A locked copy of your own records is on the phone | Only emergency cards are stored |
| 8 | Medicines and insurance policies are kept (privacy and family texts) | Not built, apart from medicines on the emergency card |
| 9 | Results are shown to a doctor when you choose | No Doctor Mode or visit summary |
| 10 | See or download everything we keep about you | The download has no consent records, page text or picture link |
| 11 | Correct anything wrong in the app | Only the emergency card can be edited |
| 12 | A member can change their own | Value review is not merged (PR 125) |
| 13 | The database is copied every night | The backup job is skipped: settings missing (step 9) |
| 14 | An unfinished sign-in is removed after 24 hours | The job runs once a day, so it can take about 48 hours |
| 15 | The deletion record holds only dates and a number | It also holds the channel; a marker with the account id is kept too (DATA_INVENTORY row 30) |
| 16 | The deletion record is removed after 12 months | True once the migration `20261222090000` is deployed |
| 17 | Everything is gone within 30 days | Needs the three `B2_TOMBSTONE_*` secrets and the lifecycle rule (docs/OWNER_SETUP.md); without the secrets no account is deleted |
| 18 | Your family will see that you have left | The person disappears from the family; there is no notice |
| 19 | A managed adult has heard "these texts" | The caregiver reads a shorter script |
| 20 | The Activity list shows who looked | The screen is there; its story is finished in PR 113 |
| 21 | Report files are kept in Europe | True only if step 7 used Europe regions |

Status on 22 Dec 2026 (checked by `node backend/supabase/scripts/publish-consent-texts.ts`, which needs no database for the dry run):
- `family-0f3fc767` (family visibility) and `disclaimer-ca2e694a` (the disclaimer; its migration `20261222045000_slice5_disclaimer_ack.sql` already publishes it when step 5 runs): **ready**, no placeholder, catalogue equals file.
- `privacy-ccac321e` (privacy notice): the text itself is **complete** (no `[OPEN]`; OD-029 to OD-033; storage "outside India, in Europe", OD-030 option A). Do not publish it: see the STOP list above. Counsel review is still recommended (OD-009).
- `managed-7fd51e33` and `parental-a8bb4b97` (people without a phone, children): drafts with the same kind of placeholders, and the app has no catalogue keys for them yet. **Not needed to join.** Publish them later with `--kinds all` once they are filled in and the app uses them.
- **You:** your name and email are not typed into the repository: add them as the GitHub repository secrets `PRIVACY_CONTACT_NAME` and `PRIVACY_CONTACT_EMAIL` (Settings, Secrets and variables, Actions). The web deploy and release workflows pass them into the builds; the app does not show them yet (STORY-109). The team lead has the compliance reviewer fill the regions and date into the privacy file and catalogue, rename the file to its new hash ("How to change a text"), update `packages/core/src/consent-versions.ts` and merge. A privacy lawyer's review is still recommended before anyone outside your relatives is invited (OD-009); this is compliance guidance, not legal advice.
- **Then, on your own machine** (never CI), with the merged `main` checked out (run `git fetch origin` first: `--apply` refuses a `HEAD` that is not in `origin/main`) and Node 26. Use the same admin connection as in 13b:
  1. Dry run (writes nothing): `SUPABASE_DB_URL=<admin connection, sslmode=verify-full> node backend/supabase/scripts/publish-consent-texts.ts`
  2. If it prints `ok` for all three texts and `would publish` for the ones not yet there, publish: `SUPABASE_DB_URL=... node backend/supabase/scripts/publish-consent-texts.ts --apply`
  The script checks the hash, the file format, that no placeholder is left, that the English catalogue equals the file word for word, and that the file is committed; `--apply` also needs the committed compliance sign-off for each version (the dry run prints `NO SIGN-OFF` for each one missing). If any check fails it writes nothing. It only inserts (never updates or deletes), in one transaction, and a second run says `already published`. It never prints the connection string.
- **Check:** the second run (dry run or `--apply`) prints `already published` for every text; in Supabase, Table Editor, `consent_text_versions` has a privacy_notice, family_visibility and disclaimer row. Once a person has agreed to a version its file is never edited (a change is a new version and a new publish).

### 13b. First owner
- **You:** on **your own machine** (never CI), with the repository checked out and Node 26:
  `SUPABASE_DB_URL=<admin connection, sslmode=verify-full> WEB_ORIGIN=https://<web origin> node backend/supabase/scripts/bootstrap-owner.ts --family-name "<family>" --display-name "<your name>"`
  The admin connection string is in Supabase, Connect (use the direct or session string and your database password; for a CA file, `SUPABASE_DB_CA_FILE`). It prints one line, the invite link. **That link is ownership of the family**: single-use, 7 days, treat it like a password; never paste it in an issue, PR, chat or log. Open it in a browser, read and tick the consent, sign in with the Google account you added as a test user. Then in the app: invite family members (QR or link); each joins with their own Google account.
- **Then:** the Before User Created hook and `redeem_invite` create your account, profile, membership and consent records; the deployment is capped at 60 accounts (`app.deployment_limits()`).
- **Check:** you see Home as owner; Family shows you; a second Google account that was never invited is refused; one invited relative can join and see the family. **Before the first report goes in,** run the three checks at the end of `docs/ops/NEW_GOOGLE_ACCOUNT.md` (gate G26). A second run of the script makes a separate family; withdraw an unused link by deleting its row in `public.invites`.

---

## Quick "done" list for the family test
- [ ] 1 GitHub rules and `production` locked
- [ ] 2 Supabase project (free, Mumbai), ref and publishable key noted
- [ ] 3 Google client, Supabase Google provider, hosted Auth settings (G26)
- [ ] 4 Edge Function secrets set (table above)
- [ ] 5 deploy-backend green and approved from `main`
- [ ] 6 Pages project and web address, token and variables (deploy-web.yml)
- [ ] 7 R2 `fhr-documents-eu`, B2 `documents-overflow`, B2 `db-backups`, CORS on both document buckets
- [ ] 8 variables and secrets by exact name
- [ ] 9 keep-alive green; backup key and first backup before real data; watchdog recommended
- [ ] 10 release key made and stored offline; release.yml run, draft published by you
- [ ] 11 Developer Console `[optional]`
- [ ] 12 deletion email: nothing to set up (OD-033, option A); send a follow-up by hand after a deletion
- [ ] 13 every row of the STOP list in 13a closed and each text signed off, texts published (13a), then bootstrap the first owner (13b)

Questions for the team lead: narrow B2 and R2 usage keys, the watchdog deploy command, and consent text publishing (`publish-consent-texts.ts`; waits on the STOP list in 13a and the compliance sign-off).
