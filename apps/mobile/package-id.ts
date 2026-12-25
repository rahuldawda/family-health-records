// The app's package ids (Android) and bundle identifier (iOS), in this one place. app.config.ts and release.yml read them; the running app asks the system (modules/fhr-app-info).
// The release id was confirmed by the owner (OD-043). It is fixed forever once an APK signed with it is installed or registered.
export const RELEASE_PACKAGE_ID = 'in.rahuldawda.familyhealth';
// The E2E build is a TEST APK, signed with a public key (docs/CI.md). It keeps this id, so it cannot block the install of the real app. The Maestro flows and the harness use it.
export const E2E_PACKAGE_ID = 'dev.fhr.app';
