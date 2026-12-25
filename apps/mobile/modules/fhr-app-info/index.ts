// The installed APK's own versionName (STORY-089). The JS config's version is not it: release.yml sets only the APK's versionName.
// The native module is looked up on each call, so a missing module cannot break startup; the answer is then "unknown".
import { requireNativeModule } from 'expo';
import type { AppIdentityPort, AppInfoPort } from '@fhr/core';

interface Native { versionName(): string | null; packageName(): string | null }

export const appInfo: AppInfoPort & AppIdentityPort = {
  packageName() {
    try {
      return requireNativeModule<Native>('FhrAppInfo').packageName() || null;
    } catch {
      return null;
    }
  },
  versionName() {
    try {
      return requireNativeModule<Native>('FhrAppInfo').versionName() || null;
    } catch {
      return null;
    }
  },
};
