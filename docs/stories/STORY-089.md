# STORY-089: Signed APK on GitHub Releases with an in-app update check

- **Role:** a parent whose app is two versions old; the owner publishing a release.
- **Goal:** the app says "Update available" and opens the download when a newer signed APK is on GitHub Releases.
- **Reason:** REQ-036; owner decision "Private signed APK on GitHub Releases; no store accounts yet".
- **Linked:** REQ-036, cross-cutting XC-target-API-36
- **Size:** one PR (release workflow that builds and signs the APK and attaches it to a draft release; update-check module in the app). Publishing the release is done by the owner, never by an agent.

## Acceptance criteria
1. **Given** a version number (MAJOR.MINOR.PATCH), **when** the owner starts `release.yml` by hand from `main` with it, **then** it uses GitHub environment `production` (owner approval per run) and its environment secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, builds and signs the release APK, verifies the signature with `apksigner verify`, and attaches the APK and a `SHA256SUMS` asset to a draft GitHub Release. *(integration: `ops/test/STORY-089.release-workflow.test.ts` parses `release.yml` for the environment, the signature verification, the draft flag, `SHA256SUMS` and the start by hand only. No tag starts a release: GitHub creates the tag `v<version>` when the owner publishes the draft.)*
2. **Given** `main.yml`, **then** any APK it builds is signed with a CI-only key, never the release key, and it references no `production` secret. *(integration: same file. The workflow is `ci.yml` today; `android-flows.yml` is checked too. The CI APK is normally signed by the Gradle build with the Expo template's public debug key, and with a key generated in the job only when it comes out unsigned; neither is the release key.)*
3. **Given** the latest GitHub Release (non-draft, non-prerelease) has a higher version than the installed app, **when** the app starts, returns to the foreground or gets its connection back, **then** it shows "Update available" with the version, and tapping "Download" opens the APK's release download URL in the browser. After GitHub has answered ("no release" is an answer too), the app does not ask again for 24 hours and keeps showing what it found. After a failed check (criterion 6) it asks again at the next of those moments, without waiting for the 24 hours. *(unit: `packages/core/test/STORY-089.update-check.test.ts` with a mocked GitHub API response; UI-mobile: `e2e/mobile/STORY-089-update-available.yaml` against a local mock of the GitHub latest-release endpoint)*
4. **Given** the same or a lower version, **then** nothing is shown. *(unit: same file)*
5. **Given** version strings, **then** comparison is by semantic version (1.10.0 > 1.9.0) and pre-release tags are ignored. *(unit: same file)*
6. **Given** the GitHub API fails, is rate-limited or the device is offline, **then** no error is shown and the check retries next time. *(unit: same file)*
7. **Given** the update check request, **then** it sends no user, device or health identifiers (only a plain GET of the public releases endpoint). *(unit: same file)*
8. **Given** the banner, **then** it can be dismissed and reappears only for a newer version. *(unit: same file)*

Note (not automated): after the owner publishes a release, a manual post-publish smoke check confirms the real endpoint returns it (the API excludes drafts and prereleases).

## Edge cases
- Empty: no releases yet: nothing shown.
- Error: see criterion 5.
- Offline: no check, no banner.
- Permissions: every role sees the banner; installing requires the user to allow installs from the browser (system setting the user changes themself).
- Older user (Calm Mode): banner in plain words with one large button.
- Doctor: banner hidden in Doctor Mode.

## Out of scope
- Silent or in-app installation. Web app versioning (Cloudflare Pages deploys). Store listings (REQ-210).
