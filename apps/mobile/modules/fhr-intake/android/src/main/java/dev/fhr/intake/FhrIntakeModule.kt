package dev.fhr.intake

import android.content.Context
import android.net.Uri
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID

// The intake of a picked report on Android (S5-A7, docs/security/S5-A7-plan.md R2, R3). The system picker hands over a content:// URI; this module reads it ONCE and writes ONE copy into files/inbox under a random name
// with no extension. It counts the bytes while copying and stops at the cap, judges the type from the first bytes, and answers with the random path, the size and the type only: never the display name, never the URI.
// It takes no persistable permission (the grant of the picker is used for this one read and then dropped), and it never opens a file or content address of this app itself.
class FhrIntakeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("no_context", "no context", null)

  override fun definition() = ModuleDefinition {
    Name("FhrIntake")

    AsyncFunction("copyIntake") { uri: String, maxBytes: Double -> copyIntake(uri, maxBytes.toLong()) }

    // The inbox copy, for the strip (the app's own copy, which is what is stored): only a file directly inside files/inbox.
    AsyncFunction("readInbox") { path: String ->
      val file = inboxFile(path) ?: throw CodedException("unreadable", "not an inbox file", null)
      FileInputStream(file).use { Base64.encodeToString(it.readBytes(), Base64.NO_WRAP) }
    }

    AsyncFunction("removeInbox") { path: String ->
      val file = inboxFile(path)
      if (file != null && file.exists() && !file.delete()) throw CodedException("unreadable", "not removed", null)
      Unit
    }

    // Every file of files/inbox: at app start and from the sign-out wipe.
    AsyncFunction("sweepInbox") {
      inboxDir().listFiles()?.forEach { if (it.isFile) it.delete() }
      Unit
    }
  }

  private fun inboxDir(): File = File(context.getFilesDir(), "inbox").also { it.mkdirs() }

  /** `path` only when it is a regular file directly inside files/inbox (canonical paths, so `..` and links do not escape). */
  private fun inboxFile(path: String): File? = try {
    val dir = inboxDir().canonicalFile
    val file = File(path).canonicalFile
    if (file.parentFile == dir) file else null
  } catch (e: IOException) {
    null
  }

  private fun refuse(code: String): Map<String, Any> = mapOf("ok" to false, "code" to code)

  /** Our own package's content authorities (and any authority that starts with it) are refused: a confused deputy could otherwise make the app upload its own private files. */
  private fun isOwnAuthority(authority: String?): Boolean {
    val own = context.packageName.lowercase()
    val a = (authority ?: return true).lowercase()
    return a == own || a.startsWith("$own.")
  }

  private fun copyIntake(address: String, maxBytes: Long): Map<String, Any> {
    val uri = try { Uri.parse(address) } catch (e: Exception) { return refuse("unreadable") }
    if (uri.scheme != "content" || isOwnAuthority(uri.authority)) return refuse("unreadable")
    if (maxBytes < 1) return refuse("too_large")
    val target = File(inboxDir(), UUID.randomUUID().toString())
    try {
      val input = context.contentResolver.openInputStream(uri) ?: return refuse("unreadable")
      var total = 0L
      val head = ByteArray(16)
      var headLength = 0
      input.use { source ->
        FileOutputStream(target).use { sink ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val n = source.read(buffer)
            if (n < 0) break
            total += n
            if (total > maxBytes) { sink.close(); target.delete(); return refuse("too_large") }
            if (headLength < head.size) { val take = minOf(n, head.size - headLength); System.arraycopy(buffer, 0, head, headLength, take); headLength += take }
            sink.write(buffer, 0, n)
          }
        }
      }
      val kind = Sniff.kind(head, headLength)
      if (total == 0L) { target.delete(); return refuse("unreadable") }
      if (kind == Sniff.HEIC) { target.delete(); return refuse("heic") }
      if (kind == Sniff.UNSUPPORTED) { target.delete(); return refuse("unsupported_type") }
      return mapOf("ok" to true, "path" to target.absolutePath, "size" to total.toInt(), "kind" to kind)
    } catch (e: Throwable) {
      // a provider that throws (a revoked grant, a missing file, a full disk): nothing is left behind and nothing of the error is passed on
      target.delete()
      return refuse("unreadable")
    }
  }
}
