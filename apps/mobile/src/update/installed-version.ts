// The version the About screen shows. No native imports: the screen's code stays testable; useUpdateCheck.ts attaches the reader of the APK.
import type { AppInfoPort } from '@fhr/core';

let app: AppInfoPort | null = null;
export function attachAppInfo(port: AppInfoPort): void {
  app = port;
}

/** The installed APK's versionName; the config's version only where there is no APK to read (iOS, later). */
export function shownVersion(configVersion: string | undefined): string {
  return app?.versionName() ?? configVersion ?? '';
}
