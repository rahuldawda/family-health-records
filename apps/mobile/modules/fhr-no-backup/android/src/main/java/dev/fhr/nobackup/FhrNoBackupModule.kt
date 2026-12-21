package dev.fhr.nobackup

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The one thing this module does: give JavaScript the absolute path of the app's no-backup folder (Context.getNoBackupFilesDir()), which Android always leaves out of cloud backup and device transfer.
// The encrypted emergency-card database lives there (docs/security/S5-B3-plan.md, R3). No permission, no file access, no other API: it returns a path and nothing else.
class FhrNoBackupModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrNoBackup")

    AsyncFunction("noBackupDir") {
      val context = appContext.reactContext ?: throw CodedException("no_context", "no context", null)
      context.getNoBackupFilesDir().absolutePath
    }
  }
}
