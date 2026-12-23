package dev.fhr.appearance

import android.content.Context
import android.os.Build
import android.view.View
import android.view.WindowInsetsController
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The colours-and-mode choice (STORY-102): one JSON text in this app's own preferences file, which MainActivity also reads at start
// (plugins/with-appearance.ts; keep the file and key names the same there). No health data, no account id; never sent or logged.
// Needs no permission. Excluded from backup and device transfer with everything else (plugins/with-data-extraction-rules.ts).
private const val FILE = "fhr_appearance"
private const val KEY = "value"

class FhrAppearanceModule : Module() {
  private fun preferences() = appContext.reactContext?.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("FhrAppearance")

    Function("get") {
      preferences()?.getString(KEY, null)
    }

    // commit(), not apply(): it says whether the value reached storage, so the screen can tell the person when it did not.
    Function("set") { value: String ->
      val saved = preferences()?.edit()?.putString(KEY, value)?.commit() ?: false
      check(saved) { "appearance_not_saved" }
    }

    Function("setNavigationBar") { dark: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        val window = activity.window
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          val light = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
          window.insetsController?.setSystemBarsAppearance(if (dark) 0 else light, light)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          @Suppress("DEPRECATION")
          val flag = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
          @Suppress("DEPRECATION")
          val flags = window.decorView.systemUiVisibility
          @Suppress("DEPRECATION")
          window.decorView.systemUiVisibility = if (dark) flags and flag.inv() else flags or flag
        }
      }
    }
  }
}
