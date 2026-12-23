import type { AppInfoPort } from '@fhr/core';

/** What the About screen shows: the installed APK's versionName; the config's version only where there is no APK to read (iOS, later). */
export function shownVersion(app: AppInfoPort, configVersion: string | undefined): string {
  return app.versionName() ?? configVersion ?? '';
}
