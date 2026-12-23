# Owner setup guide

For the owner. Written 19 Dec 2026 by the team lead. This replaces Part 2 of docs/DISCOVERY_SUMMARY.md.

You do these steps yourself: agents never create accounts, type passwords or add secrets. Keep every password and
key in your password manager, never in the repository, an email or a chat.

**About the click paths.** They come from each provider's documentation as read on 19 Dec 2026. Dashboards change,
and some labels below were not checked against a live screen (marked *unverified*). If a menu looks different,
tell the team lead what you see rather than guessing.

**Words used here:**
- A **secret** is hidden after you save it. GitHub, Supabase and Cloudflare never show it again.
- A **variable** is visible to anyone who can read the repository. Use variables only for values that are safe to publish.
- An **environment** is a named group of secrets in GitHub (`ops`, `preview`, `production`). Only jobs allowed into
  that group can read its secrets.

**What "When" means in the tables:**
- **Now:** do it today.
- **Slice N:** wait until the team lead starts that slice and asks.
- **Wait:** on hold for a security fix. Do not create it yet.

**Two values you invent yourself:** `JOB_SECRET` and `WATCHDOG_SECRET`. Generate each one in your password manager
as a 40-character random password, letters and digits only. Each is used in two places, given in the tables, and the
value must be identical in both.

**Typing secrets safely with the GitHub CLI.** The commands below ask for the value and hide what you type, so the
value never lands in your shell history. Paste it when asked and press Enter. Run them in PowerShell; you are already
signed in with `gh auth login`.

---

## 0. GitHub repository settings (done, plus one step now)
Done: the public repository, ruleset `protect-main`, push protection, and the environments `ops`, `preview` and
`production`.

**Now:** Settings → Rules → Rulesets → `protect-main` → Require status checks to pass → Add checks. Add all eight:
`lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`. Save. From then on, nothing
merges into `main` unless all eight are green.

**Now:** lock the `production` environment, so only you can approve a deploy and only from `main`. Settings →
Environments → `production`:
1. Tick **Required reviewers** and add yourself.
2. Under **Deployment branches and tags**, choose **Selected branches and tags**, then add `main`.
3. Untick **Allow administrators to bypass configured protection rules**.

Before you approve a deploy run, check that its branch reads `main`. If it reads anything else, reject it.

## 1. Supabase Edge Function secrets
These secrets are for the small server programs in Supabase. Where: supabase.com → your project → **Edge Functions →
Secrets → Add new secret** (*unverified label*). Type the name exactly as shown and paste the value.

| Name | What the value looks like | Where to find it | When |
| --- | --- | --- | --- |
| `JOB_SECRET` | 40 random letters and digits | You generate it (see above). The same value goes into GitHub env `ops` (section 3) | Now |
| `WATCHDOG_SECRET` | 40 random letters and digits | You generate it. The same value goes into the Cloudflare Worker (section 5) | Now |
| `GOOGLE_WEB_CLIENT_ID` | `1234…-abc….apps.googleusercontent.com` | console.cloud.google.com → your project → Google Auth Platform → **Clients** → the Web client (section 4 says how to create it) | Slice 2 |
| `RATE_LIMIT_HMAC_KEY` | 64 random hex characters (at least 32 characters) | You generate it, for example `openssl rand -hex 32` in a terminal, and paste it. It stays only in Supabase: never in GitHub, never in a file. Until it is set, `invite-preview` and `prepare-invite` answer 503 and nobody can join. Changing it later makes every open handover invite unusable (they are bound to it); make those invites again | Slice 2 |
| `WEB_ORIGIN` | The production web address that invite links use: `https`, no trailing slash | Set it in Supabase (Dashboard, Edge Functions, Secrets, or `supabase secrets set WEB_ORIGIN=https://<web origin> --project-ref <ref>`). It is not a GitHub secret, and deploy-backend.yml does not set it. Until it is set, `create-invite` answers 500 and no invite can be made | Slice 3 |
| `R2_ACCOUNT_ID` | 32 letters and digits | dash.cloudflare.com → **R2 object storage** → Overview, "Account ID" on the right (*unverified label*) | Slice 4 |
| `R2_ACCESS_KEY_ID` | about 32 letters and digits | R2 → **Manage API tokens** → Create → permission **Object Read & Write**, applied to bucket `fhr-documents` only. Shown once, so copy it straight away | Slice 4 |
| `R2_SECRET_ACCESS_KEY` | about 64 letters and digits | Shown once, on the same screen as `R2_ACCESS_KEY_ID` | Slice 4 |
| `R2_BUCKET` | `fhr-documents` | The name you gave the bucket: R2 → Create bucket, location hint **Europe** (OD-030, 23 Dec 2026; not Asia-Pacific), public access off | Slice 4 |
| `B2_DOCS_KEY_ID` | about 25 letters and digits | backblaze.com → **Application Keys** → Add a New Application Key → bucket `documents-overflow`, **Read and Write**. This key stays in Supabase only, never in GitHub | Slice 4 |
| `B2_DOCS_APPLICATION_KEY` | about 31 letters and digits | Shown once, on the same screen as `B2_DOCS_KEY_ID` | Slice 4 |
| `B2_DOCS_BUCKET` | `documents-overflow` (or with your prefix) | backblaze.com → **Buckets** → the bucket name. Create it as Private with default encryption on | Slice 4 |
| `B2_S3_ENDPOINT` | `s3.<your region>.backblazeb2.com` | Buckets → the bucket → "Endpoint". **The region must be in Europe** (OD-030). Backblaze sets it when the account is created (ADR-004 decision 8), so choose the European region at sign-up. If your endpoint shows another region, stop and tell the team lead before creating the bucket | Slice 4 |
| `B2_REGION` | the middle part of your endpoint | Read it from `B2_S3_ENDPOINT`; a name that starts with `us-` is not in Europe | Slice 4 |
| `R2_ROUTING_THRESHOLD_BYTES` | `9000000000` | You type it exactly: new documents go to R2 until about 9 GB is used, then to the B2 bucket. It must be at most 10000000000 (the R2 free tier). **Until it and the eight R2 and B2 values above are set, every upload and download answers 503 "try again later"** (the functions refuse to run on a guess). Optional, leave unset for now: `MAX_UPLOAD_BYTES` (largest file allowed; unset means no limit) | Slice 4 |

**Deleted-account markers (slice 4, `process-deletions`).** When an account is deleted for good, the nightly job writes a tiny marker, `tombstones/<account id>.json` (the account id and the time, nothing else), to the **`db-backups`** bucket, so that a restored backup can be cleaned again. Three more Supabase secrets:
- `B2_TOMBSTONE_BUCKET`: `db-backups` (or with your prefix), the same bucket as the backups.
- `B2_TOMBSTONE_KEY_ID` and `B2_TOMBSTONE_APPLICATION_KEY`: a Backblaze application key for the `db-backups` bucket with the **name prefix `tombstones/`** (so it can touch nothing but the markers) and the capability **`writeFiles` only**: no read, no list of files, no delete. Add `listBuckets` only if the first marker write is refused without it. It must not be the backup key, and it must not be able to write a "backup": the dumps are encrypted to the owner's public key, so anyone who could write into the bucket could plant a fake one that the quarterly restore would accept. The key lives in the Supabase secrets, a more exposed place than the GitHub `ops` environment that holds the backup key. The B2 capability names (`writeFiles`, `listBuckets`) and the name-prefix option are **UNVERIFIED**: the Backblaze application-key page could not be opened on 21 Dec 2026; check them in the console or `b2 key create`, and ask the team lead for the checked command if the console offers only "Read and Write".
- A lifecycle rule that deletes `tombstones/` objects 30 days after they are written, so a marker lives at least as long as the backups it protects. The nightly purge (`purge.yml`, 04:27 UTC) runs about two hours after the backup (`backup.yml`, 02:05 UTC): the marker is written after the dump of that night, never before it. Whether B2 lifecycle rules can be limited to a prefix (a "fileNamePrefix" in the rule) is **UNVERIFIED**: the Backblaze lifecycle-rules page could not be opened on 21 Dec 2026. Check it when you set the rule; if a rule cannot be scoped to `tombstones/`, tell the team lead before turning it on, because an unscoped rule would also delete the backups on its own schedule.
Until these three are set, the job cannot write a marker and so deletes no account (it answers 500 `deletion_incomplete` and keeps the account for the next night).
**The nightly purge deletes files with these same keys (slice 4, `purge-trash`).** Deleting a document that has been in the Trash for 30 days needs a key that can delete objects:
- **B2:** the `B2_DOCS_KEY_ID` key made above is **Read and Write** on `documents-overflow`, which includes delete (ADR-004 decision 7).
- **R2:** the token made above is **Object Read & Write** on the documents bucket, which Cloudflare lists as covering delete as well (**UNVERIFIED**: the R2 token-permission page could not be opened on 21 Dec 2026; if the first purge answers 500 `purge_incomplete` with failures, check this first).
- A separate delete-only key for the purge job is not set up: the job would need its own secret names and a code change, and the same storage secrets already carry the delete right. The purge runs as an Edge Function, with the Supabase secrets only; no storage key goes into GitHub.

### 1a. Bucket CORS rule (both document buckets; slice 4)

Without this, uploads from the **web app** fail in the browser (the Android app is not subject to CORS). Do it once on each of the R2 bucket (`R2_BUCKET`) and the B2 bucket (`B2_DOCS_BUCKET`).
The rule allows the web app's own address and nothing else. That address is the value of `WEB_ORIGIN` in section 1 (`https`, no trailing slash): type exactly the same text.

| Setting | Value |
| --- | --- |
| Allowed origin | the value of `WEB_ORIGIN`, and no other (no `*`) |
| Allowed methods | `PUT` (web uploads, S5-A6) and `GET` (the data export); nothing else (`HEAD` too only if the screen insists) |
| Allowed request headers | `content-type` only: the one header the web client sends on the PUT (`create-upload` answers `headers: {content-type}`; the browser sets `content-length` itself) |
| Allowed origin, extra | the production web origin only: no preview or local origin on a production bucket. No credentials. No exposed headers needed |
| Max age | 3600 seconds, if asked |

- **R2:** dash.cloudflare.com → R2 object storage → the bucket → **Settings** → **CORS Policy** → **Add CORS policy** → the **JSON** tab → paste (replace the origin with your `WEB_ORIGIN`), then **Save**:
  ```json
  [{ "AllowedOrigins": ["https://YOUR-WEB-ORIGIN"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
  ```
  Verified 22 Dec 2026 against `src/content/docs/r2/buckets/cors.mdx` in https://github.com/cloudflare/cloudflare-docs at commit faf1eabfdef622d066cf57b8d40d16cb59bea257: the dashboard JSON is an array of rules with `AllowedOrigins`, `AllowedMethods`, `AllowedHeaders`, `ExposeHeaders` and `MaxAgeSeconds`; the screens are the ones named above; the page's own presigned-upload example is `PUT` with `Content-Type`. The page's CLI form is a different shape (`{"rules": [{"allowed": {"origins": [...], "methods": [...]}}]}`) and does not show the header fields, so use the dashboard JSON. Propagation can take up to 30 seconds.
- **B2:** backblaze.com → **Buckets** → the bucket → **CORS Rules** → custom rules (not "share everything"). One rule: origin = your `WEB_ORIGIN`, operations `s3_put` and `s3_get`, allowed headers `content-type`, max age 3600. Or with the B2 CLI (`b2 bucket update BUCKET --cors-rules '<json>'`):
  ```json
  [{ "corsRuleName": "web-upload", "allowedOrigins": ["https://YOUR-WEB-ORIGIN"], "allowedOperations": ["s3_put", "s3_get"], "allowedHeaders": ["content-type"], "maxAgeSeconds": 3600 }]
  ```
  Verified 22 Dec 2026: the command and the `--cors-rules` flag (a JSON string) in `b2/_internal/console_tool.py`, and the rule field names `corsRuleName`, `allowedOrigins`, `allowedOperations`, `allowedHeaders`, `exposeHeaders`, `maxAgeSeconds` in `.sdkharness/tests/conformance-file-lifecycle.py` (`bucket_cors`), both in https://github.com/Backblaze/B2_Command_Line_Tool at commit 0f11aea06fd038d5f8c0a3b4c9af1a7ce9bf3b6d.
  **UNVERIFIED:** the operation names `s3_put` and `s3_get`. Neither that repo nor https://github.com/Backblaze/b2-sdk-python (ab0b1875b3f424835df848f28641e368fc90862c) contains them (the repo's test only uses `b2_download_file_by_id` and `b2_download_file_by_name`), because the server defines the list. A browser PUT to the S3-compatible endpoint is believed to need `s3_put`, not a `b2_` operation. In the console, pick the operations whose names say S3 and upload; if the CLI refuses the names, read the allowed list from its error.
- Check afterwards: upload a small PDF from the web app. If the browser console says a request to the bucket was "blocked by CORS policy", the origin or the header in the rule does not match.

## 2. GitHub variables (safe to publish)
Where: github.com → the repository → **Settings → Secrets and variables → Actions → Variables tab → New repository
variable**. Use the **Repository variables** list, not a variable inside an environment. The scheduled jobs check these
before they start, and they can't see environment variables at that point.

Or from PowerShell (it asks for the value):
```powershell
gh variable set SUPABASE_PROJECT_REF --repo rahuldawda/family-health-records
```

| Name | What the value looks like | Where to find it | When |
| --- | --- | --- | --- |
| `SUPABASE_PROJECT_REF` | 20 lowercase letters, e.g. `abcdefghijklmnopqrst` | Supabase → Project Settings → General → "Project ID" (*unverified label*). It is also the part of your project URL before `.supabase.co`. **Fix now:** today it holds the whole URL | Now |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | Supabase → Project Settings → **API Keys** → the publishable key. Never copy the `sb_secret_…` key anywhere | Done |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | Your project ref inside that address | Set (your decision). Until the deploy step, the daily jobs show a "Not deployed yet" warning and skip; they don't fail or email you |
| `GOOGLE_WEB_CLIENT_ID` | `….apps.googleusercontent.com` | The same value as in section 1 | Slice 2 |
| `BACKUP_AGE_RECIPIENTS` | `age1…` (about 60 characters) | The **public** key printed when you make the backup key (section 6) | With the backup key |
| `B2_BACKUP_BUCKET` | `db-backups` (or with your prefix) | Backblaze → Buckets. Create it Private, default encryption on, and add a lifecycle rule (Lifecycle settings → custom, prefix empty): hide after 5 days, delete 1 day after hiding | With the backup key |
| `B2_S3_ENDPOINT`, `B2_REGION` | as in section 1 | as in section 1 | With the backup key |
| `B2_DOCS_BUCKET` | as in section 1 | as in section 1 | Slice 4 |
| `R2_ACCOUNT_ID`, `R2_BUCKET` | as in section 1 | as in section 1 | Slice 4 |
| `CLOUDFLARE_ACCOUNT_ID` | the same value as `R2_ACCOUNT_ID` | as in section 1 | Slice 10 |
| `PAGES_PROJECT_NAME` | `fhr-web` | Cloudflare → Workers & Pages → Create → Pages → Direct Upload, with a one-line `index.html` as a placeholder | Slice 10 |
| `VITE_STORAGE_ORIGINS` | the exact origins of your two storage endpoints, separated by a space: `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com https://s3.<B2_REGION>.backblazeb2.com` (at most two; `https` and the host only: no path, no port, no `*`) | Build variable of the web build (Cloudflare Pages build settings, or where the production build runs). It lets the web app's content security policy allow downloads from the signed links of "Download my data" and "Export everything I can see". **The production build fails, with a message, without it.** It is a repository *variable*, not a secret: the origins are public. The build or deploy workflow reads it as `VITE_STORAGE_ORIGINS` The host form is **UNVERIFIED**: the signer uses path-style addressing with the host of `R2_S3_ENDPOINT` / `B2_S3_ENDPOINT` (`backend/supabase/functions/_shared/storage.ts`), so copy the host of the endpoint you set in section 1, and check Cloudflare's and Backblaze's S3 endpoint pages (not re-read on 20 Dec 2026) | Slice 4 (the data export) |

## 3. GitHub environment secrets
Where: github.com → the repository → **Settings → Environments** → click the environment (`ops`, `preview` or
`production`) → **Environment secrets → Add environment secret**.

Or from PowerShell (it asks for the value and hides it). Change the name and the environment for each row:
```powershell
gh secret set JOB_SECRET --env ops --repo rahuldawda/family-health-records
```

| Environment | Name | What the value looks like | Where to find it | When |
| --- | --- | --- | --- | --- |
| `ops` | `JOB_SECRET` | 40 random characters | The same value as in section 1 | Now |
| `ops` | `SUPABASE_DB_POOLER_URL` | `postgresql://postgres.<ref>:<password>@aws-…pooler.supabase.com:5432/postgres` | Supabase → **Connect** (top of the project page) → **Session pooler** (*unverified label*) → copy, then replace `[YOUR-PASSWORD]` with your database password | With the backup key |
| `ops` | `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY` | key id and key | A key for `db-backups` that can only list and write (no read, no delete). The console may offer only "Read and Write", which can also delete backups, so the team lead will give you a checked command-line command | **Wait** |
| `ops` | `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY` | key id and key | Replaced by list-only keys; the team lead gives you the commands | **Wait** |
| `ops` | `R2_USAGE_ACCESS_KEY_ID`, `R2_USAGE_SECRET_ACCESS_KEY` | key id and key | An R2 read token could download every document. The usage job will measure R2 another way | **Wait** |
| `production` | `SUPABASE_DB_PASSWORD` | the database password you chose | Your password manager (you set it when you created the Supabase project). Only the migrations step uses it. It is the database's own password, so it gives full access to the database, whatever the token's scope. The token's scope does not limit that step | Now (the deploy workflow uses it) |
| `production` | `SUPABASE_ACCESS_TOKEN` | `sbp_…` | supabase.com → your account (top right) → **Access Tokens** → generate a **scoped** token, not the full-access legacy kind. Scope it to this project only. The CLI 3.7.0 help for `supabase link`, `supabase db push` and `supabase functions deploy` lists what each command might need. This workflow needs only `project_admin_read`, `database_pooling_config_read`, `edge_functions_read` and `edge_functions_write`. The help also lists `database_write` and `projects_read`, but those are only for runs with no database password or in an interactive terminal, so do not add them: `database_write` would let the token alone change the database. The dashboard labels may differ from these CLI names, so match them by meaning (for example, "Edge Functions Read and write"). Do not add API key or API key secret permissions: the link step reads keys only if it can, and copes without them, and the secret key bypasses row-level security. Use the expiry date Supabase shows when you generate the token, and set your renewal reminder from that date ("Renewing the deploy token", below) | Now (the deploy workflow uses it) |
| `preview` and `production` | `CLOUDFLARE_API_TOKEN` | about 40 characters | Cloudflare → My Profile → **API Tokens** → Create Token → Custom → permission Account · Cloudflare Pages · Edit, this account only. Add the same token to both environments | Slice 10 |
| `production` | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | | The release key (section 6, later) | Slice 10 |

### Deploying, and renewing the deploy token
- **Deploying:** the deploy workflow (`deploy-backend.yml`) runs when database or function changes merge into
  `main`, or when you start it by hand (Actions → deploy-backend → Run workflow). Each run waits for your approval:
  open the run, then click **Review deployments → production → Approve and deploy**. Normally only the newest waiting run is kept; if an older run is still waiting for you, approve or reject it first. A run that is already running is never cancelled. A run started from any branch other than `main` is skipped.
  If a step fails with a permission error, the team lead tells you the exact permission the token needs.
- **Renewing the token:** put a reminder in your calendar a week before it expires.
  1. Generate a new scoped token with the same permissions.
  2. Replace the `production` secret `SUPABASE_ACCESS_TOKEN`:
     `gh secret set SUPABASE_ACCESS_TOKEN --env production --repo rahuldawda/family-health-records`.
  3. Delete the old token in Supabase.

  An expired token makes the deploy fail at its first step. Nothing else stops working.

## 4. Supabase Auth: Google sign-in (slice 2)
First, in Google: console.cloud.google.com → new project → Google Auth Platform:
1. **Branding and Audience:** External; the working app name; no logo, because a logo triggers Google's brand
   verification; scopes `openid`, `email` and `profile` only.
2. Keep the app in **Testing**, and add each family member's Google account as a test user (at most 100).
3. **Clients → Create client → Web application.** Under Authorised redirect URIs, add
   `https://<project-ref>.supabase.co/auth/v1/callback`.

Then in Supabase → **Authentication → Sign In / Providers → Google** (*unverified label*): turn it on, and paste the
values below. The Android client needs the package name (OD-022) and the signing key fingerprints; you create it
with the team lead in slice 2.

| Field | Value | Where to find it | When |
| --- | --- | --- | --- |
| Client IDs | the Web client ID first; later, after a comma, the Android client ID | Google → Clients | Slice 2 |
| Client secret | `GOCSPX-…` | Google → Clients → the Web client. It goes **only** here: never in GitHub or anywhere else | Slice 2 |

## 5. The Cloudflare Worker watchdog (later; the team lead gives deploy steps)
This small daily job notices when the GitHub jobs stop running and opens an issue for you. Where: Cloudflare →
Workers & Pages → `fhr-watchdog` → **Settings → Variables and Secrets** (*unverified label*).

| Name | Kind | What the value looks like | Where to find it | When |
| --- | --- | --- | --- | --- |
| `WATCHDOG_SECRET` | secret | 40 random characters | The same value as in section 1 | With the Worker |
| `GITHUB_WATCHDOG_TOKEN` | secret | `github_pat_…` | github.com → your photo → Settings → Developer settings → **Fine-grained tokens** → Generate. Repository access: this repository only. Permissions: Issues (read and write) and Actions (read and write). Set an expiry date and put a reminder in your calendar | With the Worker |
| `SUPABASE_URL` | variable | `https://<project-ref>.supabase.co` | as in section 2 | With the Worker |
| `SUPABASE_PUBLISHABLE_KEY` | variable | `sb_publishable_…` | as in section 2 | With the Worker |
| `GITHUB_REPO` | variable | `rahuldawda/family-health-records` | this repository | With the Worker |

## 6. Keys you keep offline
- **Backup key (when the team lead asks; with the held B2 key):**
  1. Install `age` 1.4.0 or later from github.com/FiloSottile/age/releases.
  2. On an offline drive, **outside any project or git folder**, run `age-keygen -o fhr-backup-key.txt`.
  3. Protect it with a passphrase: `age -p fhr-backup-key.txt > fhr-backup-key.txt.age`. Keep the passphrase in your
     password manager.
  4. Delete the plain `fhr-backup-key.txt`, and copy `fhr-backup-key.txt.age` to a second offline drive.
  5. The printed **public** key (`age1…`) goes into `BACKUP_AGE_RECIPIENTS`.

  The protected file is the only way to read a backup. docs/ops/RESTORE.md shows how to use it.
- **Android release key (slice 10):**
  `keytool -genkeypair -v -keystore fhr-release.jks -alias fhr -keyalg RSA -keysize 4096 -validity 10000`.
  Keep two offline copies: losing it forces everyone to reinstall.
- **Android Developer Console (slice 10):** a limited distribution account (free, up to 50 devices). Registering
  the package waits for the app name (OD-022) and the release key.

## Checklist
- [x] GitHub repository, ruleset `protect-main`, push protection, environments `ops`, `preview` and `production`
- [x] Supabase project in Mumbai; `SUPABASE_PUBLISHABLE_KEY` variable
- [ ] Add the 8 required checks to `protect-main` (section 0) (**now**)
- [ ] Fix `SUPABASE_PROJECT_REF` so it holds only the ref (section 2) (**now**)
- [ ] `JOB_SECRET` in Supabase and GitHub env `ops`; `WATCHDOG_SECRET` in Supabase (sections 1 and 3) (**now**)
- [x] `SUPABASE_URL` variable (the jobs skip with a warning until the deploy step)
- [ ] Backup: B2 bucket `db-backups`, the narrow backup key (**wait**), the age key pair, `BACKUP_AGE_RECIPIENTS`, `SUPABASE_DB_POOLER_URL`, `B2_S3_ENDPOINT`, `B2_REGION`, `B2_BACKUP_BUCKET`
- [ ] Usage keys for R2 and B2 (**wait**)
- [ ] Lock the `production` environment: you are the required reviewer, deployment branch `main` only, administrator bypass off (section 0) (**now**)
- [ ] Deploy secrets in `production`: the scoped `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` (**now**); then approve the first deploy run
- [ ] Google OAuth client and the Supabase Google provider (slice 2); the `RATE_LIMIT_HMAC_KEY` function secret (section 1)
- [ ] R2 bucket and token, B2 `documents-overflow` and its key (slice 4)
- [ ] Watchdog Worker (with its deploy steps)
- [ ] Pages project and Cloudflare token; release key; Developer Console (slice 10)
