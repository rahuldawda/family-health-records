# STORY-095: Target Android API 36

- **Role:** the owner, who wants the APK to stay store-ready.
- **Goal:** the Android app targets API level 36.
- **Reason:** PRD cross-cutting "target Android API 36" and "store rules still followed".
- **Linked:** XC-target-API-36, REQ-036
- **Size:** one PR (Expo config / build properties and a CI check on the built APK).

## Acceptance criteria
1. **Given** the mobile app config, **then** `targetSdkVersion` is exactly 36 and `compileSdkVersion` is at least 36 (37 in slice 1, because Expo SDK 58 libraries require it; compileSdk changes no runtime or store behaviour). *(unit: `apps/mobile/test/STORY-095.target-sdk.test.ts` reading the resolved Expo config)*
2. **Given** a built release APK in CI, **then** the manifest in the APK reports `targetSdkVersion` 36 (checked with the Android build tools, e.g. `aapt2 dump badging`), and the job fails otherwise. *(integration: CI job `android`, script `apps/mobile/scripts/check-target-sdk` tested by `apps/mobile/test/STORY-095.check-target-sdk.test.ts`)*
3. **Given** the merged manifest, **then** it requests only the permissions listed in `docs/compliance/DATA_INVENTORY.md`; any extra permission fails the check. *(integration: same script)*
4. **Given** the app built against API 36, **then** the smoke flow (launch, sign-in screen) passes with no crash on an API 36 emulator, or on API 34 if Maestro cannot drive API 36 (OD-017, decided 19 Dec 2026). *(UI-mobile: `e2e/mobile/STORY-095-api36-smoke.yaml`)*

## Edge cases
- Error: a dependency that forces a lower target fails the build check.
- Offline / permissions / older user / doctor: not applicable.

## Out of scope
- Play Store listing (REQ-210). Choosing `minSdkVersion` (team lead ADR).
