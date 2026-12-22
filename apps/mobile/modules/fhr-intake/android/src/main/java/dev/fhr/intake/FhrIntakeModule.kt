package dev.fhr.intake

import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The Expo module of the intake (S5-A7): it only exposes IntakeEngine to JavaScript (the work, the rules and the notes for android-qa are there). No permission, nothing else exposed.
class FhrIntakeModule : Module() {
  private val engine: IntakeEngine
    get() = IntakeEngine(appContext.reactContext ?: throw CodedException("no_context", "no context", null))

  override fun definition() = ModuleDefinition {
    Name("FhrIntake")

    AsyncFunction("copyIntake") { uri: String, maxBytes: Double -> engine.copyIntake(uri, maxBytes.toLong()) }

    // The inbox copy, for the strip (the app's own copy, which is what is stored): only a file directly inside files/inbox.
    AsyncFunction("readInbox") { path: String ->
      val bytes = engine.readInbox(path) ?: throw CodedException("unreadable", "not an inbox file", null)
      Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    // WebP to PNG, lossless, for the photo PDF (React embeds PNG and JPEG only); both files are in files/inbox and the cap applies to the PNG.
    AsyncFunction("webpToPng") { path: String, maxBytes: Double -> engine.webpToPng(path, maxBytes.toLong()) }

    AsyncFunction("removeInbox") { path: String ->
      if (!engine.removeInbox(path)) throw CodedException("unreadable", "not removed", null)
      Unit
    }

    // Every file of files/inbox: at app start and from the sign-out wipe.
    AsyncFunction("sweepInbox") {
      engine.sweepInbox()
      Unit
    }
  }
}
