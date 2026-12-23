# ADR-013: The in-app invite QR scanner, and the verified App Link

Status: DRAFT, 23 Dec 2026 (team lead owns ADRs). Author: android-developer. Reviewers: security-engineer, compliance-reviewer, design-manager.
Story: STORY-067 AC10, AC13; SR-31.

## Context
AC10 needs a QR scanner in the Android app; SI-10 describes one with the camera permission shown first. Two ways were compared:
Google's code scanner in Google Play services (Google's own screen), or our own camera view (CameraX plus a decoder).

**What could be read, 23 Dec 2026.** developers.google.com and dl.google.com are not reachable from the build session (network policy). The Google facts below come from
**search-result summaries** of the pages named, not from the pages themselves: re-read them before the first release. The dependency version and the manifest entry were also
read in the source of `expo-camera` 58.0.15 (npm), which uses the same library.

| Question | Finding | Source |
| --- | --- | --- |
| Price | ML Kit's APIs are offered at no cost. No price or quota was found for the code scanner. The terms page text about fees was not seen | https://developers.google.com/ml-kit/guides , https://developers.google.com/ml-kit/migration/android |
| Permission | The app needs no camera permission | https://developers.google.com/ml-kit/vision/barcode-scanning/code-scanner |
| What leaves the device | Images are processed on the device and Google does not store the image or result. ML Kit SDKs do send Google device model and OS version, package name and app version, performance metrics (latency, settings, input and output size), over HTTPS, for diagnostics and usage analytics; more only with auto-zoom, which we do not turn on | code-scanner page above; https://developers.google.com/ml-kit/android-data-disclosure |
| Offline first use | The scanner is a module Play services downloads: at install time (store installs, with the manifest entry), on request, or at first use. Once present it needs no network. **A sideloaded APK may need a connection for the first scan** | code-scanner page; https://developers.google.com/android/guides/module-install-apis |
| Minimum Android | The pages summarised disagree: API 21 or API 23. Both are below the app's minimum | https://developers.google.com/ml-kit/vision/barcode-scanning/code-scanner |
| Without Play services | It cannot run. The app says so and paste stays usable | by design; not tested on such a phone |
| Library | `com.google.android.gms:play-services-code-scanner:16.1.0` | https://developers.google.com/ml-kit/release-notes ; expo-camera 58.0.15 |

## Decision (proposed)
1. **Use Google's code scanner** (`modules/fhr-qr-scanner`, interface `QrScannerPort` in `packages/core`). No camera permission, no camera code of ours to keep safe, the APK size change is
   not measured. QR format only.
2. A scanned text is untrusted: it goes through `parsePastedInvite` with `allowedInviteOrigins`, as a pasted text does. Nothing else is opened, nothing is logged or stored (AC13).
3. Cancel returns to SI-10 silently. Any failure (no Play services, module not there yet, no camera, camera off) shows one message and paste stays usable; on failure the app also asks Play services to install the module.

**Rejected: our own camera view** with ZXing or bundled ML Kit. It would show SI-10 as written and (with ZXing) send nothing to Google, but it needs the `CAMERA` permission (blocked today, and sensitive in Play's
review of health apps), more native code and a larger APK. **If compliance does not accept ML Kit's diagnostics, this is the fallback** (ZXing, not bundled ML Kit, which reports the same way).

## For the reviewers: what is new
- **Permission:** none. CI's `check:apk` confirms the merged manifest.
- **Dependency:** `play-services-code-scanner:16.1.0` and what it brings (Play services base, ML Kit barcode types, possibly Google's `datatransport` telemetry transport: not verified).
- **Data flows:** (a) ML Kit diagnostics to Google as in the table (needs a DATA_INVENTORY row and a Data safety entry; this is the first ML Kit part in the app); (b) Play services downloads the scanner module from Google;
  (c) the camera image, which holds the invite token as a QR code, is decoded by Play services on the phone.
- The app's privacy text says nothing about any of this yet.

## The screen, compared with SI-10 (design manager to decide)
- No camera permission step (UP-3 words, "Open phone settings", "The camera is off for this app") and no "Point the camera at the QR code" label: the camera screen and its words are Google's.
- "Scan the QR code" is the filled button at the top of the content; "Use this link" is now outlined and stays pinned at the bottom. The paste field is shown directly, as before, not behind "Paste the link".
- New words: `signin.scan.notInvite` "This is not an invite link." (SI-10's words) and `signin.scan.unavailable` "We could not open the scanner. Check your internet and try again, or paste the link."
- Not changed: the welcome button still says "I have an invite link" (SI-1 adds "or QR code"; the web has no scanner and shares the string).

## The verified App Link (prepared, off)
`apps/mobile/app-link.ts` adds an `autoVerify` intent filter for `https://<web origin>/join` only when the build has `EXPO_PUBLIC_WEB_ORIGIN` (https, default port), `ANDROID_APP_LINK_CERT_SHA256`, and a package id that is not
the placeholder `dev.fhr.app`; never in the E2E build. `apps/mobile/scripts/write-assetlinks.ts <dir>` writes the matching `.well-known/assetlinks.json` from the same values. Requirements read (search summaries, 23 Dec 2026):
https://developer.android.com/training/app-links/verify-applinks and https://developer.android.com/training/app-links/configure-assetlinks .

**Left for release** (after OD-022):
1. Put the final package id in `app.config.ts` (the developer test "still the placeholder" changes with it).
2. Set the release certificate's SHA-256 (public) as a repository variable and pass `ANDROID_APP_LINK_CERT_SHA256` to the prebuild step of `release.yml`, beside `EXPO_PUBLIC_WEB_ORIGIN`.
3. In `deploy-web.yml`, run `write-assetlinks.ts` on the built web folder, and check the live file: 200, `application/json`, no redirect, not replaced by the app's fallback page (Cloudflare Pages behaviour not verified).
4. On the signed release APK on a real phone: `adb shell pm get-app-links <package>` shows the host verified, and a link tapped in WhatsApp opens the invite screen. Then scan a real QR code from SI-8, once with the phone freshly installed.
