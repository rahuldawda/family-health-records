# ADR-009: APK distribution and in-app update check

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead · Reviewers: devops-release, security-engineer, compliance-reviewer

## Context
The owner chose a private signed APK on GitHub Releases and no store accounts yet
(REQ-036; owner decision "Distribution").
Facts checked on 19 Dec 2026:
- **Developer verification.** Android developer verification is enforced from 30 Sep 2026 in
  Brazil, Indonesia, Singapore and Thailand, on certified devices running Android 8 or later.
  Global expansion is "in 2027 and beyond", and no date for India is published
  (https://developer.android.com/developer-verification).
- **Limited distribution account.** It is free, allows up to **50 explicitly authorised
  devices**, and needs a Google account with 2-Step Verification and a payments profile.
  Devices are added by a QR code or link handshake
  (https://developer.android.com/developer-verification/guides/limited-distribution).
- **Package registration.** A package is registered with its name and the SHA-256 of the
  signing certificate
  (https://developer.android.com/developer-verification/guides/android-developer-console).
- **GitHub latest-release API.** `GET /repos/{owner}/{repo}/releases/latest` excludes drafts
  and prereleases (https://docs.github.com/en/rest/releases/releases). Unauthenticated calls
  are limited to 60 an hour per IP
  (https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

## Decision
1. **Signing key.** The owner generates the release key locally with `keytool` (instructions in
   DISCOVERY_SUMMARY). It goes into the `production` environment as `ANDROID_KEYSTORE_BASE64`,
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The owner keeps
   an offline copy: losing the key means everyone must uninstall, losing their offline cache,
   to get the next version.
2. **Versioning.** Tag `vMAJOR.MINOR.PATCH`. `versionCode = MAJOR*10000 + MINOR*100 + PATCH`,
   which only ever goes up.
3. **Release.**
   1. `release.yml` builds and signs the APK.
   2. It runs the 16 KB check and `apksigner verify`.
   3. It computes the SHA-256 and attaches the APK, `SHA256SUMS` and an SBOM to a **draft**
      release.
   4. The owner publishes the release. Agents never publish.
4. **Update check.**
   1. On app start, on return to the foreground and when the connection returns, the app calls the
      latest-release endpoint with no auth and no user data. The User-Agent is the app name and version only.
      After an answer it does not call again for 24 hours. A failed check (no connection, rate limit,
      error, unreadable answer) is tried again at the next of those moments. Redirects are refused.
   2. If the tag is newer than the installed `versionName`, a non-blocking "Update available"
      card opens the release's APK asset URL in the browser. The download and the system
      installer take over from there.
   3. The app doesn't request `REQUEST_INSTALL_PACKAGES`, because Play restricts that
      permission and the browser path doesn't need it.
   4. Network errors are silent. The 60-an-hour limit is ample at one call a day per device.
   5. GitHub sees the device's IP; this is listed in docs/compliance/DATA_INVENTORY.md.
5. **Integrity.** Android refuses an update signed with a different key, which is the real
   protection. The release notes show the SHA-256 for anyone who checks by hand.
6. **Developer Console.** Register the final package name and the release certificate's
   SHA-256 under the owner's limited distribution account before the first release. Reason:
   enforcement for India has no date yet, and a registered package doesn't need to change.
   **Risk:** the 50-device cap fits about 15 family members, but "then friends' families"
   (owner decision "Audience") could exceed it. The owner chose the limited account for now and revisits the cap before
   friends' families join (OD-008); the alternative is a full account (identity verification, one-time $25).
7. **Web deploy.** Wrangler direct upload from GitHub Actions to Cloudflare Pages
   (`CLOUDFLARE_API_TOKEN` scoped to Pages edit, `CLOUDFLARE_ACCOUNT_ID`), with the CSP and
   other headers in `_headers`. Reason: the build happens in CI, so the Pages free plan's
   500 builds a month and single concurrent build don't matter
   (https://developers.cloudflare.com/pages/platform/limits/). No official statement was found
   that Pages is being replaced by Workers static assets; this is re-checked in slice 10.

## Consequences
- Installing means "allow installs from this browser" once. The install guide (slice 10)
  covers it in plain words with screenshots.
- Update checks depend on GitHub's API being reachable. The app works without it.

## Addendum, 20 Dec 2026: PDFium gate on the release APK (security review of #74, condition before the first release)
The release workflow, once it exists (slice 10), runs `node scripts/ci/check-apk-pdfium.mjs --apk <release.apk> --lock apps/mobile/modules/fhr-pdf/pdfium.lock.json` on the **signed release APK**, with the lock as it is
checked in (every ABI with `shipped: true`: arm64-v8a, armeabi-v7a and x86_64), and a failure **blocks the release**: no GitHub Release is created. The check only unzips and hashes the APK and reads its ELF files, so it needs no emulator.
Why: the pull request and main builds make fewer ABIs (ADR-008 update), so armeabi-v7a is not gated there, and a 32-bit phone could otherwise get the binding's own unidentified PDFium if the packaging picked it
(ADR-010 D3.1). armeabi-v7a stays shipped. Source: security review of PR #74 (20 Dec 2026, finding 5). Open: the workflow itself does not exist yet; until it does, no APK is released.
