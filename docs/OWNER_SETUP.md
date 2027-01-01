# Owner setup guide

For the owner. Written 19 Dec 2026 by the team lead. This replaces Part 2 of docs/DISCOVERY_SUMMARY.md.

**For the first release, follow [OWNER_RELEASE_SETUP.md](OWNER_RELEASE_SETUP.md)**: the same steps in order, with the
commands. This file is the reference behind it. Ticks and "Done" were checked against run history and the GitHub API
on 23 Dec 2026.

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
- **Do not set:** creating it would be unsafe. Leave it out.

**Two values you invent yourself:** `JOB_SECRET` and `WATCHDOG_SECRET`. Generate each one in your password manager
as a 40-character random password, letters and digits only. Each is used in two places, given in the tables, and the
value must be identical in both.

**Typing secrets safely with the GitHub CLI.** The commands below ask for the value and hide what you type, so the
value never lands in your shell history. Paste it when asked and press Enter. Run them in PowerShell; you are already
signed in with `gh auth login`.

---

## 0. GitHub repository settings (one step open)
Done: the public repository, ruleset `protect-main`, push protection, and the environments `ops`, `preview` and
`production`.

Done: the eight required checks (`lint-types`, `unit`, `db`, `functions`, `golden`, `web-e2e`, `android`, `security`) are on
`protect-main`.

**Now (not done: the deploy runs of 22 and 23 Dec 2026 started with no approval):** lock the `production` environment, so only you can approve a deploy and only from `main`. Settings →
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
| `JOB_SECRET` | 40 random letters and digits | You generate it (see above). The same value goes into GitHub env `ops` (section 3) | Done |
| `WATCHDOG_SECRET` | 40 random letters and digits | You generate it. The same value goes into the Cloudflare Worker (section 5) | With the Worker (optional) |
| `GOOGLE_WEB_CLIENT_ID` | `1234…-abc….apps.googleusercontent.com` | console.cloud.google.com → your project → Google Auth Platform → **Clients** → the Web client (section 4 says how to create it) | Slice 2 |
| `RATE_LIMIT_HMAC_KEY` | 64 random hex characters (at least 32 characters) | You generate it, for example `openssl rand -hex 32` in a terminal, and paste it. It stays only in Supabase: never in GitHub, never in a file. Until it is set, `invite-preview` and `prepare-invite` answer 503 and nobody can join. Changing it later makes every open handover invite unusable (they are bound to it); make those invites again | Slice 2 |
| `WEB_ORIGIN` | The production web address that invite links use: `https`, no trailing slash | Set it in Supabase (Dashboard, Edge Functions, Secrets, or `supabase secrets set WEB_ORIGIN=https://<web origin> --project-ref <ref>`). It is not a GitHub secret, and deploy-backend.yml does not set it. Until it is set, `create-invite` answers 500 and no invite can be made | Slice 3 |
| `R2_ACCOUNT_ID` | 32 letters and digits | dash.cloudflare.com → **R2 object storage** → Overview, "Account ID" on the right (*unverified label*) | Slice 4 |
| `R2_ACCESS_KEY_ID` | about 32 letters and digits | R2 → **Manage API tokens** → Create → permission **Object Read & Write**, applied to bucket `fhr-documents-eu` only. Shown once, so copy it straight away | Slice 4 |
| `R2_SECRET_ACCESS_KEY` | about 64 letters and digits | Shown once, on the same screen as `R2_ACCESS_KEY_ID` | Slice 4 |
| `R2_BUCKET` | `fhr-documents-eu` | The name you gave the bucket: R2 → Create bucket, location hint **Western Europe** (OD-030; not a jurisdiction: the code cannot reach a jurisdiction bucket), public access off | Slice 4 |
| `B2_DOCS_KEY_ID` | about 25 letters and digits | backblaze.com → **Application Keys** → Add a New Application Key → bucket `documents-overflow`, **Read and Write**. This key stays in Supabase only, never in GitHub | Slice 4 |
| `B2_DOCS_APPLICATION_KEY` | about 31 letters and digits | Shown once, on the same screen as `B2_DOCS_KEY_ID` | Slice 4 |
| `B2_DOCS_BUCKET` | `fhr-documents-overflow-...`, made by `node ops/setup/backblaze.mjs` (bucket names are shared by all Backblaze customers, so each gets six random characters) | backblaze.com → **Buckets** → the bucket name. Create it as Private with default encryption on | Slice 4 |
| `B2_S3_ENDPOINT` | `s3.<your region>.backblazeb2.com` | Buckets → the bucket → "Endpoint". **The region must be in Europe** (OD-030). Backblaze sets it when the account is created (ADR-004 decision 8), so choose the European region at sign-up. If your endpoint shows another region, stop and tell the team lead before creating the bucket | Slice 4 |
| `B2_REGION` | the middle part of your endpoint | Read it from `B2_S3_ENDPOINT`; a name that starts with `us-` is not in Europe | Slice 4 |
| `R2_ROUTING_THRESHOLD_BYTES` | `9000000000` | You type it exactly: new documents go to R2 until about 9 GB is used, then to the B2 bucket. It must be at most 10000000000 (the R2 free tier). **Until it and the eight R2 and B2 values above are set, every upload and download answers 503 "try again later"** (the functions refuse to run on a guess). Optional, leave unset for now: `MAX_UPLOAD_BYTES` (largest file allowed; unset means no limit) | Slice 4 |

**Deletion markers (`process-deletions` and `save-about-you`).** Before a person is removed for good, the app writes a tiny marker (an id and the time, nothing else) to the **`db-backups`** bucket, so that a restored backup can be cleaned again: `tombstones/<account id>.json` for a deleted account, `tombstones/profile-<profile id>.json` for a withdrawn managed profile, `tombstones/refused-<account id>.json` for a sign-up refused as under 18. Three more Supabase secrets:
- `B2_TOMBSTONE_BUCKET`: `db-backups` (or with your prefix), the same bucket as the backups.
- `B2_TOMBSTONE_KEY_ID` and `B2_TOMBSTONE_APPLICATION_KEY`: a Backblaze application key for the `db-backups` bucket with the **name prefix `tombstones/`** (so it can touch nothing but the markers) and the capability **`writeFiles` only**: no read, no list of files, no delete. Add `listBuckets` only if the first marker write is refused without it. It must not be the backup key, and it must not be able to write a "backup": the dumps are encrypted to the owner's public key, so anyone who could write into the bucket could plant a fake one that the quarterly restore would accept. The key lives in the Supabase secrets, a more exposed place than the GitHub `ops` environment that holds the backup key. The capability names and `--name-prefix` were checked on 23 Dec 2026 in github.com/Backblaze/B2_Command_Line_Tool (commit 3c134a4) and b2-sdk-python (ab0b187). If the console offers only "Read and Write", use the command in OWNER_RELEASE_SETUP.md group 2.
- A lifecycle rule that deletes `tombstones/` objects 30 days after they are written, so a marker lives at least as long as the backups it protects. The nightly purge (`purge.yml`, 04:27 UTC) runs about two hours after the backup (`backup.yml`, 02:05 UTC): the nightly job writes its markers after that night's dump; a refusal marker is written at once. B2 lifecycle rules can be limited to a prefix (`fileNamePrefix`, same two repositories, 23 Dec 2026): use the command in OWNER_RELEASE_SETUP.md group 2.
Until these three are set, the job cannot write a marker and so deletes no account or profile, and cannot finish an under-18 refusal (it answers 500 `deletion_incomplete` and keeps the account for the next night).
**The nightly purge deletes files with these same keys (slice 4, `purge-trash`).** Deleting a document that has been in the Trash for 30 days needs a key that can delete objects:
- **B2:** the `B2_DOCS_KEY_ID` key made above is **Read and Write** on `documents-overflow`, which includes delete (ADR-004 decision 7).
- **R2:** the token made above is **Object Read & Write** on the documents bucket, which Cloudflare lists as covering delete as well (**UNVERIFIED**: the R2 token-permission page could not be opened on 21 Dec 2026; if the first purge answers 500 `purge_incomplete` with failures, check this first).
- A separate delete-only key for the purge job is not set up: the job would need its own secret names and a code change, and the same storage secrets already carry the delete right. The purge runs as an Edge Function, with the Supabase secrets only; no storage key goes into GitHub.

### Backblaze: keep only the last version (`documents-overflow`)

**Do this before the first family report is uploaded.** Backblaze keeps old versions of files. When the app deletes a report's
file, Backblaze only hides it; without this setting the file stays there for good.

1. Sign in at backblaze.com, open **Buckets** (under B2 Cloud Storage).
2. On the bucket `documents-overflow` (your `B2_DOCS_BUCKET`), click **Lifecycle Settings**.
3. Choose **Keep only the last version of the file**.
4. Click **Update Bucket**.

The same with the command-line tool (paste as one line):
`.\b2.exe bucket update --lifecycle-rule '{"daysFromUploadingToHiding":null,"daysFromHidingToDeleting":1,"fileNamePrefix":""}' documents-overflow`

**Warning: `daysFromUploadingToHiding` must stay empty (`null`) on this bucket.** A number there hides live reports that many
days after upload and then deletes them for good. Do not copy the `db-backups` rules to this bucket. The empty `fileNamePrefix`
(every file) is right here and wrong on `db-backups`. The command replaces any rules already on the bucket.

A deleted file is then gone about 2 days later. The daily `usage` job checks this: it goes red with `warning:hidden_versions` when a
hidden version is older than 3 days.

Not verified on a live bucket: the menu labels (from search summaries of Backblaze's pages, which could not be opened, 23 Dec
2026: https://www.backblaze.com/docs/cloud-storage-lifecycle-rules), the command (form checked in Backblaze's command-line tool
source, not run), and that the list-only usage key (`listFiles`) may list file versions. Check once after setting it: upload a
made-up file in the console, delete it by name, and look 2 days later with all versions shown; it must be gone.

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
  Backblaze took the operation names `s3_put` and `s3_get` on 1 Jan 2027, and answered a browser's upload check for the web address (the owner's run of `ops/setup/backblaze.mjs`, which makes this rule).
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
| `SUPABASE_PROJECT_REF` | 20 lowercase letters, e.g. `abcdefghijklmnopqrst` | Supabase → Project Settings → General → "Project ID" (*unverified label*). It is also the part of your project URL before `.supabase.co`. | Done |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | Supabase → Project Settings → **API Keys** → the publishable key. Never copy the `sb_secret_…` key anywhere | Done |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | Your project ref inside that address | Done |
| `GOOGLE_WEB_CLIENT_ID` | `….apps.googleusercontent.com` | The same value as in section 1 | Slice 2 |
| `BACKUP_AGE_RECIPIENTS` | `age1…` (about 2000 characters: age 1.4.0 makes a key that also resists quantum computers) | The **public** half of the backup key; `ops/setup/keys.mjs` sets it (section 6) | With the backup key |
| `B2_BACKUP_BUCKET` | `db-backups` (or with your prefix) | Backblaze → Buckets. Create it Private, default encryption on, and add two lifecycle rules: prefix `db-`, hide after 5 days and delete 1 day later; prefix `tombstones/`, hide after 30 and delete 1 later (never an empty prefix: it would delete the markers after 6 days) | With the backup key |
| `B2_S3_ENDPOINT`, `B2_REGION` | as in section 1, but the endpoint **with `https://` in front** (the jobs need it) | as in section 1 | With the backup key |
| `B2_DOCS_BUCKET` | as in section 1 | as in section 1 | Slice 4 |
| `R2_ACCOUNT_ID`, `R2_BUCKET` | as in section 1 | as in section 1 | **Do not set** yet: `usage.yml` would start and fail without the usage keys |
| `WEB_ORIGIN` | as in section 1 | The same text as the Supabase secret; `release.yml` builds it into the app | With the Pages project |
| `CLOUDFLARE_ACCOUNT_ID` | the same value as `R2_ACCOUNT_ID` | as in section 1 | Slice 10 |
| `PAGES_PROJECT_NAME` | `fhr-web` | Create it with `wrangler pages project create fhr-web --production-branch main` (OWNER_RELEASE_SETUP.md group 1) | Slice 10 |
| `VITE_STORAGE_ORIGINS` | the exact origins of your two storage endpoints, separated by a space: `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com https://s3.<B2_REGION>.backblazeb2.com` (at most two; `https` and the host only: no path, no port, no `*`) | Build variable of the web build (Cloudflare Pages build settings, or where the production build runs). It lets the web app's content security policy allow downloads from the signed links of "Download my data" and "Export the family's records". **The production build fails, with a message, without it.** It is a repository *variable*, not a secret: the origins are public. The build or deploy workflow reads it as `VITE_STORAGE_ORIGINS` The host form is **UNVERIFIED**: the signer uses path-style addressing with the host of `R2_S3_ENDPOINT` / `B2_S3_ENDPOINT` (`backend/supabase/functions/_shared/storage.ts`), so copy the host of the endpoint you set in section 1, and check Cloudflare's and Backblaze's S3 endpoint pages (not re-read on 20 Dec 2026) | Slice 4 (the data export) |

## 3. GitHub environment secrets
Where: github.com → the repository → **Settings → Environments** → click the environment (`ops`, `preview` or
`production`) → **Environment secrets → Add environment secret**.

Or from PowerShell (it asks for the value and hides it). Change the name and the environment for each row:
```powershell
gh secret set JOB_SECRET --env ops --repo rahuldawda/family-health-records
```

| Environment | Name | What the value looks like | Where to find it | When |
| --- | --- | --- | --- | --- |
| `ops` | `JOB_SECRET` | 40 random characters | The same value as in section 1 | Done |
| `ops` | `SUPABASE_DB_POOLER_URL` | `postgresql://postgres.<ref>:<password>@aws-…pooler.supabase.com:5432/postgres` | Supabase → **Connect** (top of the project page) → **Session pooler** (*unverified label*) → copy, then replace `[YOUR-PASSWORD]` with your database password | With the backup key |
| `ops` | `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY` | key id and key | A key for `db-backups` that can only list and write (no read, no delete). The console may offer only "Read and Write", which can also delete backups, so use the command in OWNER_RELEASE_SETUP.md group 2 | With the backup key |
| `ops` | `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY` | key id and key | A list-only key for both B2 buckets: the command is in OWNER_RELEASE_SETUP.md group 2 | With the backup key |
| `ops` | `R2_USAGE_ACCESS_KEY_ID`, `R2_USAGE_SECRET_ACCESS_KEY` | key id and key | Do not create: an R2 read key could download every document, and no other measure is built. The usage job stays off, so release gate G19 needs your written waiver | **Do not set** |
| `production` | `SUPABASE_DB_PASSWORD` | the database password you chose | Your password manager (you set it when you created the Supabase project). Only the migrations step uses it. It is the database's own password, so it gives full access to the database, whatever the token's scope. The token's scope does not limit that step | Done |
| `production` | `SUPABASE_ACCESS_TOKEN` | `sbp_…` | supabase.com → your account (top right) → **Access Tokens** → generate a **scoped** token, not the full-access legacy kind. Scope it to this project only. The CLI 3.7.0 help for `supabase link`, `supabase db push` and `supabase functions deploy` lists what each command might need. This workflow needs only `project_admin_read`, `database_pooling_config_read`, `edge_functions_read` and `edge_functions_write`. The help also lists `database_write` and `projects_read`, but those are only for runs with no database password or in an interactive terminal, so do not add them: `database_write` would let the token alone change the database. The dashboard labels may differ from these CLI names, so match them by meaning (for example, "Edge Functions Read and write"). Do not add API key or API key secret permissions: the link step reads keys only if it can, and copes without them, and the secret key bypasses row-level security. Use the expiry date Supabase shows when you generate the token, and set your renewal reminder from that date ("Renewing the deploy token", below) | Done |
| `production` only | `CLOUDFLARE_API_TOKEN` | about 40 characters | Cloudflare → My Profile → **API Tokens** → Create Token → Custom → permission Account · Cloudflare Pages · Edit, this account only. Never put it in `preview`: a token there could also deploy production without your approval | Slice 10 |
| `production` | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | | The release key (section 6, later) | Slice 10 |

**Repository secrets** (not inside an environment; `gh secret set NAME --repo rahuldawda/family-health-records`).
`release.yml` and `deploy-web.yml` stop without them. They are secrets only so that the public logs hide them: anyone can
read both in the web app and the APK.

| Name | What the value looks like | Where to find it | When |
| --- | --- | --- | --- |
| `PRIVACY_CONTACT_NAME` | your name | The grievance contact (OD-029) | With the first web deploy |
| `PRIVACY_CONTACT_EMAIL` | an email address you are happy to publish | Your choice (question open on 23 Dec 2026) | With the first web deploy |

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
   `https://<project-ref>.supabase.co/auth/v1/callback`, and the web address with a trailing slash
   (`https://<web origin>/`): the web app sends exactly that to Google.

Then in Supabase → **Authentication → Sign In / Providers → Google** (*unverified label*): turn it on, and paste the
values below. The Android client needs the package name (OD-022) and the signing key fingerprints; you create it
with the team lead in slice 2.

| Field | Value | Where to find it | When |
| --- | --- | --- | --- |
| Client IDs | the Web client ID first; later, after a comma, the Android client ID | Google → Clients | Slice 2 |
| Client secret | `GOCSPX-…` | Google → Clients → the Web client. It goes **only** here: never in GitHub or anywhere else | Slice 2 |

### 4a. Database settings to check before family use (change history)

**Done on 1 Jan 2027** by the owner; the values are in docs/team/OPEN_FOLLOWUPS.md.

`backend/supabase/config.toml` sets local stacks only; the hosted project is checked by hand. The change history (old and new values,
typed reasons) must not reach a log or a second API. Setting names and their places in the dashboard are *unverified*; nothing here
has been checked on the hosted project.
- Data API, exposed schemas: `public` only (remove `graphql_public`).
- The `pg_graphql` extension: off.
- In the SQL Editor, `show log_statement;`, `show log_min_duration_statement;`, `show log_parameter_max_length;` and
  `show log_parameter_max_length_on_error;`, and write the answers down. The team lead confirms that they put no statement
  values into the logs.
- The message of a failed database call can quote what someone typed. A migration (`20261222115000_quiet_postgres_log.sql`) therefore keeps error and
  warning messages of the app, the Edge Functions and the nightly jobs out of the Postgres log; our own log lines and lost connections still appear.
  Only new connections get it (PostgREST renews its own after 30 minutes at most by default, so wait that long after the deploy). Check it in the SQL Editor:
  `select rolconfig from pg_roles where rolname = 'authenticator';` must show `log_min_messages=log`. If it does not, the project refused it (the
  deploy does not stop or say so): tell the team lead. It belongs to the role, so a backup does not hold it: check again after a restore.
  - To see the errors for a short time while looking for a fault: `alter role authenticator set log_min_messages = 'warning';`, wait for new
    connections, and repeat the fault with made-up values only, because everyone's errors are logged meanwhile. Afterwards switch it back:
    `alter role authenticator set log_min_messages = 'log';` and run the check again.

## 5. The Cloudflare Worker watchdog (optional; commands in OWNER_RELEASE_SETUP.md)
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
- **Backup key and Android release key:** `node ops/setup/keys.mjs` makes both, locks them and leads you through two copies, in your own Google Drive and on your phone (docs/OWNER_RELEASE_SETUP.md, group 5).
  The locked `fhr-backup-key.txt.age` is the only way to read a backup; docs/ops/RESTORE.md shows how to use it. Losing `fhr-release.jks` forces everyone to reinstall.
- **Android Developer Console (slice 10):** a limited distribution account (free, up to 50 devices). Registering
  the package waits for the app name (OD-022) and the release key.

## Checklist
Ticked items are proven by run history or the GitHub API (23 Dec 2026). "Check" means nobody can see it from outside.
- [x] GitHub repository, ruleset `protect-main` with the 8 required checks, environments `ops`, `preview`, `production`
- [x] Supabase project in Mumbai; `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_REF` variables
- [x] `JOB_SECRET` in Supabase and GitHub env `ops` (keep-alive and purge succeed)
- [x] Deploy secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` (deploy-backend succeeds)
- [ ] Lock the `production` environment: you are the required reviewer, branch `main` only, administrator bypass off (**not done**)
- [ ] Backup: B2 bucket, keys, age key pair and their GitHub settings (not set: the backup job is skipped)
- [ ] Usage keys (off on purpose; see section 3)
- [ ] Check: push protection, Google OAuth client, Supabase Google provider, `RATE_LIMIT_HMAC_KEY`, `WEB_ORIGIN`, `GOOGLE_WEB_CLIENT_ID`
- [ ] Check: R2 bucket and token, B2 `documents-overflow` and its key, CORS
- [ ] Watchdog Worker (optional)
- [ ] Pages project and Cloudflare token; release key; privacy contact secrets; Developer Console (optional)
