package dev.fhr.securewindow

import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// FLAG_SECURE on the app window (STORY-078 AC5, OD-020, SR-16): blocks screenshots, screen recording and the recents thumbnail.
// Needs no permission. This replaces expo-screen-capture, which registers a screenshot observer that needs DETECT_SCREEN_CAPTURE and
// killed the app at startup without it. Fails closed: with no activity the promise is rejected, so the caller keeps the screen blank.
class FhrSecureWindowModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrSecureWindow")

    AsyncFunction("setSecure") { on: Boolean, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("no_activity", "no activity", null)
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
          else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("failed", e.javaClass.simpleName, null)
        }
      }
    }
  }
}
