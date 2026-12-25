# ADR-013: The verified App Link for invites

Status: DRAFT, 23 Dec 2026 (team lead owns ADRs). Author: android-developer. Reviewer: security-engineer.
Story: STORY-067 AC10; SR-31. The in-app QR scanner, the other half of AC10, is not part of this: it is v1.1 (OD-042, owner, 25 Dec 2026).

## Context
AC10 needs `https://<web origin>/join#t=...` to open the app without a browser. Verification needs the final package id (`in.rahuldawda.familyhealth`, OD-043) and the release certificate's fingerprint, which does not exist yet.

Android's requirements, from search-result summaries of these pages on 23 Dec 2026 (the pages themselves could not be opened from the build session; re-read them before the release):
https://developer.android.com/training/app-links/verify-applinks and https://developer.android.com/training/app-links/configure-assetlinks .
The file is served over HTTPS at `/.well-known/assetlinks.json`, as `application/json`, with no redirect; the fingerprint is that of the signing key, in upper case.

## Decision (proposed): prepare it, off
`apps/mobile/app-link.ts` adds an `autoVerify` intent filter for `https://<web origin>/join` only when the build has all three of
- `EXPO_PUBLIC_WEB_ORIGIN` (https, default port),
- `ANDROID_APP_LINK_CERT_SHA256` (public, not a secret),
- a package id that is not the test build's `dev.fhr.app`;

and never in the E2E build. `apps/mobile/scripts/write-assetlinks.ts <dir>` writes the matching `.well-known/assetlinks.json` from the same values. The link's parser is unchanged: exact origin, path `/join`, token in the fragment.
No new permission, dependency or data flow.

## The signing check (security review of f0f77c7c, AL1)
`release.yml` passes the repository variable `ANDROID_APP_LINK_CERT_SHA256` to the prebuild, and the signing job fails when it is set and no entry in it is the certificate that signed the APK, or one entry is the
public test key's (read from the APK as it was before re-signing). A second entry is only for a planned key change. A wildcard host is refused by `app-link.ts` (AL2).

## Left for release
1. Done: the package id is in `apps/mobile/package-id.ts`, which `app.config.ts` reads.
2. Set the repository variable `ANDROID_APP_LINK_CERT_SHA256` to the release certificate's SHA-256 **in the AA:BB:... form**: without colons the app build and the web deploy now fail.
3. Done (25 Dec 2026): `deploy-web.yml` runs `write-assetlinks.ts` on the built web folder with the same values and, after a production upload, `ops/check-assetlinks.ts` checks the live file (docs/CI.md). A set but unusable fingerprint now fails the app build and the web deploy. Owner steps: OWNER_RELEASE_SETUP.md group 7 step 3.
4. On the signed release APK: its manifest has exactly this one https filter; on a real phone `adb shell pm get-app-links <package>` shows the host verified, and a link tapped in WhatsApp opens the invite screen.
