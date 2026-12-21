package dev.fhr.nobackup

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The app's no-backup folder (Context.getNoBackupFilesDir(), which Android always leaves out of cloud backup and device transfer) and the few file operations the encrypted emergency-card store needs there
// (docs/security/S5-B3-plan.md, R3). No permission. Names are bare file names only; no name, no path and no text is logged, and an error carries a code only.
class FhrNoBackupModule : Module() {
  private val dir: java.io.File
    get() = (appContext.reactContext ?: throw CodedException("no_context", "no context", null)).getNoBackupFilesDir()

  private fun <T> guarded(work: (NoBackupFiles) -> T): T = try {
    work(NoBackupFiles(dir))
  } catch (e: NoBackupFiles.BadName) {
    throw CodedException("bad_name", "bad name", null)
  } catch (e: NoBackupFiles.Failed) {
    throw CodedException("io_failed", "io failed", null)
  }

  override fun definition() = ModuleDefinition {
    Name("FhrNoBackup")

    AsyncFunction("noBackupDir") { dir.absolutePath }

    AsyncFunction("writeText") { name: String, text: String -> guarded { it.writeText(name, text) }; Unit }
    AsyncFunction("remove") { name: String -> guarded { it.remove(name) }; Unit }
    AsyncFunction("list") { guarded { it.list() } }
    AsyncFunction("exists") { name: String -> guarded { it.exists(name) } }
  }
}
