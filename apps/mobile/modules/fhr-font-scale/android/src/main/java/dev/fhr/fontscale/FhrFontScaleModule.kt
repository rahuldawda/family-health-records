package dev.fhr.fontscale

import android.content.ComponentCallbacks
import android.content.Context
import android.content.res.Configuration
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// STORY-001: a new text size reaches JavaScript (useWindowDimensions) while the app stays in front. React Native's DeviceInfo module reads the font scale only in onHostResume, and the activity is no longer
// made anew for it (plugins/with-font-scale.ts), so a change from the quick settings would leave our layout rules with the old value. That one module is told to read again; it sends its event only when the
// value changed. Not a resume of the whole app: AppState, and with it the app lock, would see that. JavaScript calls nothing here. No permission, nothing stored or logged.
class FhrFontScaleModule : Module() {
  private var app: Context? = null
  private var react: ReactContext? = null // kept here: `appContext` throws when a change arrives while the module is being taken down

  private val callbacks = object : ComponentCallbacks {
    override fun onConfigurationChanged(newConfig: Configuration) {
      (react?.getNativeModule("DeviceInfo") as? LifecycleEventListener)?.onHostResume()
    }

    @Deprecated("Deprecated in Java")
    override fun onLowMemory() = Unit
  }

  override fun definition() = ModuleDefinition {
    Name("FhrFontScale")

    OnCreate {
      react = appContext.reactContext as? ReactContext
      app = react?.applicationContext
      app?.registerComponentCallbacks(callbacks)
    }

    OnDestroy {
      app?.unregisterComponentCallbacks(callbacks)
      app = null
      react = null
    }
  }
}
