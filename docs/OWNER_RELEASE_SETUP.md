# Owner set-up for the first release

For the owner, on Windows. Written 23 Dec 2026 by devops-release. Do the groups in this order; each website once.
Background: docs/OWNER_SETUP.md, docs/PROD_SETUP.md. Where those differ from this file, follow this file.

**Never send in chat, email, an issue or a screenshot:** any password, key, token, connection string, client secret,
keystore or `.age` file, or the invite link. Safe to tell the team lead: bucket names, regions, the web address, the
package id, names of settings, error messages (look for a key inside them first). Keep every value in your password manager.

**Money.** R2 and B2 may ask for a payment card (not verified for either; you have allowed a card if billing alerts are on).
R2 is pay-as-you-go: above the free 10 GB-month, 1 million writes or lists and 10 million reads a month, it charges
(Cloudflare docs repository, `r2/pricing.mdx`, commit 2d434ec, read 23 Dec 2026). Set billing alerts. If a screen shows a
price to pay now or a paid plan, stop and ask. B2's free amount and card rule could not be read: check them on screen.

| Group | Where | Today? |
| --- | --- | --- |
| 1 Cloudflare | web address, file storage, deploy token | Yes |
| 2 Backblaze | second storage, backup keys | Yes |
| 3 Google Cloud | sign-in | Web client yes; Android client needs the signing key from group 5 (section 7 step 1) |
| 4 Supabase | function secrets, sign-in settings | Yes |
| 5 Your PC | backup key, Android signing key | Yes; keep both offline |
| 6 GitHub | lock, variables, secrets | Yes, all of it |
| 7 Later | Android registration, consent texts, first sign-in | Waits (see the group) |

Already working, do not redo: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`,
`SUPABASE_DB_PASSWORD`, `JOB_SECRET` (both places), and the eight required checks on `main` (run history, 23 Dec 2026).

Before you start: install PowerShell 7.3 or later (`$PSVersionTable.PSVersion` shows it), Node 26, git and `gh`, and clone
the repository. Run the commands below in PowerShell 7, in the repository folder.

## 1. Cloudflare (dash.cloudflare.com)
1. Create the web app project (not the dashboard upload: it cannot set the production branch). Run `npx wrangler@4.176.2 login`,
   then `npx wrangler@4.176.2 pages project create fhr-web --production-branch main`.
   Note the address it prints (`https://fhr-web.pages.dev`, or with extra letters). That exact text, no trailing slash, is **WEB_ORIGIN** below.
2. Note your **Account ID** (R2 object storage, Overview, Account Details).
3. R2 object storage, **Create bucket** `fhr-documents-eu`. Location: choose **Western Europe** (a hint, not a guarantee).
   Then open its Settings: **Location** must say Western Europe. If not, stop and tell the team lead.
   Do **not** choose "Specify jurisdiction": the app cannot reach such a bucket. Leave public access off.
4. R2 Overview, API Tokens, **Manage**, create a token: **Object Read & Write**, only `fhr-documents-eu`. Save the
   **Access Key ID** and **Secret Access Key** (shown once): `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
5. The bucket, Settings, **CORS Policy**, Add, JSON tab, paste with your address, Save:
   `[{"AllowedOrigins":["WEB_ORIGIN"],"AllowedMethods":["GET","PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3600}]`
6. Profile, Settings, API tokens, **Create token**, start from scratch, account policy **Cloudflare Pages: Edit**, this account
   only. Save it for `CLOUDFLARE_API_TOKEN`.

## 2. Backblaze (backblaze.com)
1. When creating the account choose a **European** region (it cannot be changed later). Create two **Private** buckets with default
   encryption on: `documents-overflow` and `db-backups`. Copy the endpoint shown on a bucket: `s3.<region>.backblazeb2.com`.
   **B2_S3_ENDPOINT** is that with `https://` in front; **B2_REGION** is the middle part. A region starting `us-` is wrong: stop.
2. Application Keys, add a key: only `documents-overflow`, Read and Write. Save as `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY`.
3. Download the Windows B2 command-line tool from github.com/Backblaze/B2_Command_Line_Tool/releases, name it `b2.exe`, then
   `.\b2.exe account authorize` (it asks for your master key id and key, made on the Application Keys page).
4. Make three narrow keys. Each prints the key id then the key, once:
   - `.\b2.exe key create --bucket db-backups fhr-backup listFiles,writeFiles` : `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`
   - `.\b2.exe key create --bucket documents-overflow --bucket db-backups fhr-usage listFiles` : `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`
   - `.\b2.exe key create --bucket db-backups --name-prefix tombstones/ fhr-tombstones writeFiles` : `B2_TOMBSTONE_KEY_ID`, `B2_TOMBSTONE_APPLICATION_KEY`
5. Deletion rules (backups gone after 7 days, deletion markers after 31). Paste as one line:
   `.\b2.exe bucket update --lifecycle-rule '{"daysFromUploadingToHiding":5,"daysFromHidingToDeleting":1,"fileNamePrefix":"db-"}' --lifecycle-rule '{"daysFromUploadingToHiding":30,"daysFromHidingToDeleting":1,"fileNamePrefix":"tombstones/"}' db-backups`
   Do not use one rule with an empty prefix: it would delete the markers after 6 days.
   Then, for `documents-overflow`, so that deleted reports really leave (before the first family report is uploaded):
   `.\b2.exe bucket update --lifecycle-rule '{"daysFromUploadingToHiding":null,"daysFromHidingToDeleting":1,"fileNamePrefix":""}' documents-overflow`
   **`daysFromUploadingToHiding` must stay `null` here: a number would delete live reports.** Menu steps and what is not verified:
   OWNER_SETUP.md, "Backblaze: keep only the last version".
6. Web uploads rule, one line with your address:
   `.\b2.exe bucket update --cors-rules '[{"corsRuleName":"web","allowedOrigins":["WEB_ORIGIN"],"allowedOperations":["s3_put","s3_get"],"allowedHeaders":["content-type"],"maxAgeSeconds":3600}]' documents-overflow`
   (`s3_put`, `s3_get` are not verified. If refused, send the team lead the error.)
7. `.\b2.exe account clear`. Each command in 4 to 6 must end without an error.

## 3. Google Cloud (console.cloud.google.com)
1. New project. Google Auth Platform: External, the app name, no logo, scopes `openid`, `email`, `profile`. Keep it in
   **Testing** and add every family member's Google address under test users.
2. Clients, Create client, **Web application**. Authorised redirect URIs, add both: `WEB_ORIGIN/` (**with** the trailing slash)
   and `https://<project-ref>.supabase.co/auth/v1/callback`. Save the client ID (`GOOGLE_WEB_CLIENT_ID`) and client secret.

## 4. Supabase (supabase.com, your project)
1. Edge Functions, Secrets (menu names here are not verified). Add each name exactly:
   - `WEB_ORIGIN` (no trailing slash), `GOOGLE_WEB_CLIENT_ID`
   - `RATE_LIMIT_HMAC_KEY`: a new random password of 64 characters
   - `R2_ACCOUNT_ID` (the Account ID), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` = `fhr-documents-eu`
   - `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY`, `B2_DOCS_BUCKET` = `documents-overflow`, `B2_S3_ENDPOINT`, `B2_REGION`
   - `R2_ROUTING_THRESHOLD_BYTES` = `9000000000`
   - `B2_TOMBSTONE_BUCKET` = `db-backups`, `B2_TOMBSTONE_KEY_ID`, `B2_TOMBSTONE_APPLICATION_KEY`
2. Authentication, Providers, Google: on, paste the client ID and secret. Turn **off**: Email, Phone, Anonymous, "Skip nonce
   checks", "Allow users without an email", manual linking, passkeys. Keep sign-ups **on**, and keep "Confirm email" **on** (it is with the
   Email settings; if you can only see it while Email is on, set it first, then turn Email off).
3. Authentication, Hooks: **Before User Created** on, Postgres function `public.hook_before_user_created`.
   Take a screenshot of 2 and 3 with no keys visible (release gate G26).
4. Copy for group 6: Connect, **Session pooler** string, with your database password in place of `[YOUR-PASSWORD]`
   (write `@ : / ? # %` in a password as `%40 %3A %2F %3F %23 %25`).

## 5. Your PC (outside the repository folder)
1. Backup key: install `age` (github.com/FiloSottile/age/releases, 1.4.0 or later). `age-keygen -o fhr-backup-key.txt`, then
   `age -p -o fhr-backup-key.txt.age fhr-backup-key.txt`, delete the plain file, keep two offline copies. The `age1...` line it
   printed is `BACKUP_AGE_RECIPIENTS`.
2. Signing key: install a JDK 17, then
   `keytool -genkeypair -v -keystore fhr-release.jks -alias fhr -keyalg RSA -keysize 4096 -validity 10000`.
   Two offline copies and the password in your password manager. **Lose it and every phone must reinstall.** If it asked for only
   one password, use it for both password secrets below.

## 6. GitHub (the repository, Settings)
1. **Do this first. Deploys currently run without your approval.** Environments, `production`: Required reviewers = you; Deployment
   branches = Selected, `main` only; untick "Allow administrators to bypass"; Save. Also check `ops` is limited to `main`.
2. Set `$R = "rahuldawda/family-health-records"`. Variables, one command each (`gh variable set NAME --repo $R`, then paste):
   `WEB_ORIGIN`, `GOOGLE_WEB_CLIENT_ID`, `PAGES_PROJECT_NAME` (`fhr-web`), `CLOUDFLARE_ACCOUNT_ID`, `B2_S3_ENDPOINT` (with `https://`),
   `B2_REGION`, `B2_BACKUP_BUCKET` (`db-backups`), `BACKUP_AGE_RECIPIENTS`, and `VITE_STORAGE_ORIGINS`, which is two addresses with one
   space: `https://<account id>.r2.cloudflarestorage.com https://s3.<region>.backblazeb2.com`
3. Secrets (`gh secret set NAME --env ops --repo $R`): `SUPABASE_DB_POOLER_URL`, `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`,
   `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`.
4. Secrets with `--env production`: `CLOUDFLARE_API_TOKEN`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`fhr`), `ANDROID_KEY_PASSWORD`, and
   `[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path "<folder>\fhr-release.jks"))) | gh secret set ANDROID_KEYSTORE_BASE64 --env production --repo $R`
5. The name and address you chose (OD-044; they are not written here, because this repository is public): `gh secret set PRIVACY_CONTACT_NAME --repo $R` and the same for `PRIVACY_CONTACT_EMAIL` (no `--env`).
   Both are visible to anyone who opens the web app or the APK.
6. Do **not** set yet: variables `R2_ACCOUNT_ID`, `R2_BUCKET`, `B2_DOCS_BUCKET`, `R2_PUBLIC_BASE_URL`; secrets `R2_USAGE_ACCESS_KEY_ID`,
   `R2_USAGE_SECRET_ACCESS_KEY`. An R2 read key could download every document. So the storage-size part of the daily usage check stays off and R2 is not checked for public access (its Backblaze checks still run). Release gate G19 asks
   for its report: releasing without it needs your written waiver in docs/OWNER_DECISIONS.md. Until then, look at storage sizes on the two sites.
7. Check: `gh variable list --repo $R`, `gh secret list --repo $R`, and the same with `--env ops` and `--env production` show the names.
   Or on GitHub: **Actions**, **settings-check**, **Run workflow**, branch `main`. It says set, missing, wrong format or wrong place for each name, never
   a value. Approve its `production` part when GitHub asks. Red means that something in its table is still to do.
   Never start it again with debug logging. It can't see two things, so look yourself: the four `ANDROID_...` signing secrets show only with
   `gh secret list --repo $R --env production`, in no other list; and `gh variable list --repo $R --env ops` and `--env production` are both empty.

8. **Lock the release tags** (once, before the first release), so a published version number can never be moved or removed.
   GitHub menu words here are **UNVERIFIED** (GitHub's help pages could not be opened on 25 Dec 2026); if yours differ, send the team lead a picture.
   1. In the repository: **Settings**, then **Rules**, **Rulesets**, **New ruleset**, **New tag ruleset**.
   2. Name it `release tags`. Set **Enforcement status** to **Active**. Leave the bypass list empty.
   3. Under **Target tags**: **Add target**, **Include by pattern**, type `v*`.
   4. Tick **Restrict updates** and **Restrict deletions**. Leave **Restrict creations** unticked, or publishing a release stops working.
   5. **Create**.

Optional, no release gate asks for it: the **watchdog**, which opens an issue when a nightly job stops. Add Supabase secret
`WATCHDOG_SECRET` (random, 40 characters). Run `npx wrangler@4.176.2 deploy --config ops/watchdog/wrangler.toml --keep-vars`, then
`npx wrangler@4.176.2 secret put NAME --config ops/watchdog/wrangler.toml` for `WATCHDOG_SECRET` and `GITHUB_WATCHDOG_TOKEN` (GitHub
fine-grained token: this repository, Issues and Actions read and write). In the Worker's settings add variables `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `GITHUB_REPO` (`rahuldawda/family-health-records`).

## 7. Later, when the team lead says
1. After you have made the signing key: Google, Clients, create an **Android** client (package name `in.rahuldawda.familyhealth`, the final id
   of OD-043, plus the certificate fingerprint from
   `keytool -list -v -keystore fhr-release.jks -alias fhr`; use the SHA-1 if the form asks for SHA-1, not verified). Add its ID after
   the web ID in Supabase's Google "Client IDs", with a comma.
2. Android Developer Console (android.google.com/developerconsole/developers, optional for India today): free limited account, up to 50
   devices; needs 2-Step Verification and a payments profile. Packages: package id `in.rahuldawda.familyhealth` and the **SHA-256** fingerprint, then the console asks
   for a signed APK (developer.android.com/developer-verification, read 23 Dec 2026).
3. **The invite link that opens the app** (the app already has the package id `in.rahuldawda.familyhealth`). In this order:
   1. Signing key: group 5 step 2 (`fhr-release.jks`). Make it once; never a second one.
   2. Read its fingerprint: `keytool -list -v -keystore fhr-release.jks -alias fhr`, the line starting `SHA256:`. Copy only the
      value after it, with the colons (`AA:BB:...`, 32 pairs). It is public, not a secret.
   3. `gh variable set ANDROID_APP_LINK_CERT_SHA256 --repo $R`, then paste. A repository variable, not a secret and not in an
      environment. `WEB_ORIGIN` (group 6 step 2) must be set too.
   4. Run `deploy-web`, target **production**, on `main`, and approve. The last step must say "The live assetlinks.json matches the
      build." A preview does not check it.
   5. Only then run `release` (the APK). It stops if the fingerprint is not the one of the key that signed the APK: then fix the
      variable, run step 4 again, then the release again.
   6. After installing the APK, tap an invite link in WhatsApp: the app must open. If the browser opens instead, tell the team lead.
   Without the variable both runs still succeed and invite links open in the browser.
4. After the consent texts are final, signed off and merged: publish them, then create the first owner (docs/PROD_SETUP.md step 13).

## 8. Each release: the pictures of the install guide
The guide for the family (docs/INSTALL_GUIDE.md) has three pictures of our app. A test phone in GitHub takes them; you move them into
the repository by hand, once per release. The words on GitHub's download and upload pages are **UNVERIFIED**.
1. GitHub, **Actions**, **android-flows**, **Run workflow**. In "Branch (or tag or commit) to build and test" type the branch the team
   lead names. In "Driver mode: groups" type `guide_pictures`. Leave the rest. Press **Run workflow** and wait for the green tick.
2. Open that run. At the bottom, under **Artifacts**, click `maestro-output-and-screens`. A zip file downloads. It is kept 7 days.
3. Unzip it. Open the folder `screens`, then `guide`. There must be three pictures: `guide-1-sign-in`, `guide-2-invite`, `guide-3-agree`.
4. Look at each one. Only the made-up names "Olive" and "Test family" may appear. No real name, email, address or health detail, no
   clock or battery bar, no small grey test words in a corner, and no button or text cut off. If anything is wrong, stop and tell the team lead.
5. Put the three pictures into a new folder named `install-guide`. On GitHub open the folder `docs`, then **Add file**, **Upload files**,
   drag the `install-guide` folder in, choose **Create a new branch for this commit**, and press **Propose changes**.
   Or attach the three pictures to the team's session instead and let the team upload them.
6. Tell the team lead the branch name. The team makes the pictures show in the guide.

## How we test it together
Start each from GitHub, Actions, the workflow, **Run workflow** on `main`. A grey "skipped" means a setting is missing: it is not a pass.
1. `keep-alive`: green, log says `ok`.
2. `deploy-backend`: it now **waits for your approval**; approve; green, `ok`. That proves the lock.
3. `backup`: green, `ok`, and `db-backups` holds `db-<today>.dump.age`.
4. `deploy-web`, target `preview` (needs group 6 step 5): approve; summary says "Deployed". Then `production` (needs final texts);
   open your address: the sign-in page loads.
5. After group 7 step 4: sign in, upload a made-up PDF, open it. "Blocked by CORS" in the browser console means a rule in 1 or 2 is wrong.
6. `restore-test`, after `backup` has run: green, `PASS`. `release` (the APK): only after group 7 (the package id is already in the app).
   If it fails with `Received status code 429`, the library server is refusing us for a while. Nothing was signed or published. Wait until the
   next day, then use **Re-run failed jobs** once; if it fails again, tell the team lead (docs/CI.md, "Release day").
7. Phone check, before you publish the first release: install the draft release's APK on two phones, one with Android 12 or newer and
   one older. In Settings, "How the app looks", choose "Same as device". Switch the phone from light to dark and back, once with the app
   open and once with it closed and reopened: the app must follow each time. On the older phone the very first moment of opening may
   show the phone's own light or dark; that is accepted. Then open a report, switch light and dark once more and try a screenshot: it must be
   blocked, and the list of recent apps must not show the report. Note both phone models, Android versions and results on the release checklist.
