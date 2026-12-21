package dev.fhr.intake

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream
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

    // WebP to PNG, lossless, for the photo PDF (React embeds PNG and JPEG only). Decodes a WebP copy in files/inbox and writes a PNG under a new random name in files/inbox, then removes the WebP; the cap applies to the PNG.
    // Android sources (developer.android.com, read 21 Dec 2026): BitmapFactory decodes WebP on every Android version we support (supported-formats: WebP decode Android 4.0+, lossless and transparency 4.2.1+; our minSdk is 24) and
    // Bitmap.compress(PNG, ...) writes PNG, a lossless format (the quality argument is ignored). A Bitmap holds no EXIF, XMP or other metadata, so none is carried over. An animated WebP gives its first frame.
    // Note for android-qa (instrumented `STORY-001.copyIntake` job): a lossless WebP fixture comes back as a PNG whose decoded pixels equal the source pixels; the WebP is gone and the PNG name matches ^[0-9a-f-]{36}$;
    // a path outside files/inbox, a PNG or JPEG, a truncated WebP and a WebP over MAX_DECODE_PIXELS are refused (unsupported_type, unreadable, too_large) and leave no new file; a cap of N bytes with a PNG of N+1 leaves nothing.
    AsyncFunction("webpToPng") { path: String, maxBytes: Double -> webpToPng(path, maxBytes.toLong()) }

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

  private class CountingSink(private val out: OutputStream, private val max: Long) : OutputStream() {
    var count = 0L
    var over = false
    override fun write(b: Int) { count++; if (count > max) { over = true; throw IOException() }; out.write(b) }
    override fun write(b: ByteArray, off: Int, len: Int) { count += len; if (count > max) { over = true; throw IOException() }; out.write(b, off, len) }
    override fun flush() = out.flush()
  }

  private fun webpToPng(path: String, maxBytes: Long): Map<String, Any> {
    val source = inboxFile(path) ?: return refuse("unreadable")
    if (maxBytes < 1) return refuse("too_large")
    val target = File(inboxDir(), UUID.randomUUID().toString())
    var bitmap: Bitmap? = null
    try {
      val head = ByteArray(16)
      val n = FileInputStream(source).use { it.read(head) }
      if (Sniff.kind(head, if (n < 0) 0 else n) != Sniff.WEBP) return refuse("unsupported_type")
      // the size is read first, so a small file that declares a huge picture is refused before anything is allocated
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(source.path, bounds)
      if (bounds.outWidth < 1 || bounds.outHeight < 1) return refuse("unreadable")
      if (bounds.outWidth.toLong() * bounds.outHeight > MAX_DECODE_PIXELS) return refuse("too_large")
      val options = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 }
      val decoded = BitmapFactory.decodeFile(source.path, options) ?: return refuse("unreadable")
      bitmap = decoded
      val sink = CountingSink(FileOutputStream(target), maxBytes)
      val written = try {
        sink.use { decoded.compress(Bitmap.CompressFormat.PNG, 100, it) }
      } catch (e: IOException) {
        if (sink.over) { target.delete(); return refuse("too_large") }
        throw e
      }
      if (!written || sink.count < 1) { target.delete(); return refuse("unreadable") }
      source.delete()
      return mapOf("ok" to true, "path" to target.absolutePath, "size" to sink.count.toInt())
    } catch (e: Throwable) {
      target.delete()
      return refuse("unreadable")
    } finally {
      bitmap?.recycle()
    }
  }

  private companion object {
    const val MAX_DECODE_PIXELS = 48_000_000L // 4 bytes a pixel is about 190 MB: the largest picture decoded
  }
}
