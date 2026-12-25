package dev.fhr.appinfo

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The versionName of the installed APK, read from the package manager (STORY-089: the update check and the About screen).
// Needs no permission: an app may always read its own package.
class FhrAppInfoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrAppInfo")

    // The id of this installed app: the release build and the test build differ (apps/mobile/package-id.ts).
    Function("packageName") {
      appContext.reactContext?.packageName
    }

    Function("versionName") {
      appContext.reactContext?.let { it.packageManager.getPackageInfo(it.packageName, 0).versionName }
    }
  }
}
