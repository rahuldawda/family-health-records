package dev.fhr.intake

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream
import java.util.UUID

// The work of the intake (S5-A7, docs/security/S5-A7-plan.md R2, R3), apart from the Expo module so that an instrumented test can build it with a Context and call it directly (android-qa, `STORY-001.copyIntake`):
//   IntakeEngine(context).copyIntake(address, maxBytes), .webpToPng(path, maxBytes), .readInbox(path), .removeInbox(path), .sweepInbox(), .inboxDir(), .inboxFile(path).
// Internal to this package: no API for JavaScript beyond what FhrIntakeModule exposes, and no permission.
// A picked content:// URI is read ONCE into ONE copy in files/inbox under a random name with no extension; the bytes are counted while copying and the copy stops at the cap, the type is judged from the first bytes, and the answer
// holds the random path, the size and the type only: never the display name, never the URI. No persistable permission is taken (the grant of the picker is used for this one read and then dropped), and an address of this app itself is refused.
internal class IntakeEngine(private val context: Context) {
  internal fun inboxDir(): File = File(context.getFilesDir(), "inbox").also { it.mkdirs() }

  /** `path` only when it is a regular file directly inside files/inbox (canonical paths, so `..` and links do not escape). */
  internal fun inboxFile(path: String): File? = try {
    val dir = inboxDir().canonicalFile
    val file = File(path).canonicalFile
    if (file.parentFile == dir) file else null
  } catch (e: IOException) {
    null
  }

  private fun refuse(code: String): Map<String, Any> = mapOf("ok" to false, "code" to code)

  /** The authority without a user (`0@`, a user id the content system reads) and without a port, in lower case: the part that names the provider. It is compared after parsing, never as a string prefix of the address (security L-A7-1). */
  private fun providerOf(authority: String?): String? {
    var a = authority ?: return null
    a = a.substringAfterLast('@')
    a = a.replace(Regex(":\\d*$"), "")
    return a.lowercase()
  }

  /** Our own package's content authorities (and any authority that starts with it) are refused: a confused deputy could otherwise make the app upload its own private files. The authority is read after parsing (the user part and the port taken off), never as a string prefix of the address. */
  internal fun isOwnAuthority(authority: String?): Boolean {
    val own = context.packageName.lowercase()
    val a = providerOf(authority) ?: return true
    return a == own || a.startsWith("$own.")
  }

  /** The answer is a map the module hands to JavaScript as it is: { ok, path, size, kind } or { ok: false, code }. */
  internal fun copyIntake(address: String, maxBytes: Long): Map<String, Any> {
    val uri = try { Uri.parse(address) } catch (e: Exception) { return refuse("unreadable") }
    if (uri.scheme != "content" || isOwnAuthority(uri.authority) || isOwnAuthority(uri.host) || isOwnAuthority(uri.encodedAuthority)) return refuse("unreadable")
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

  // WebP to PNG, lossless, for the photo PDF (React embeds PNG and JPEG only). Decodes a WebP copy in files/inbox and writes a PNG under a new random name in files/inbox, then removes the WebP; the cap applies to the PNG.
  // Android sources (developer.android.com, read 21 Dec 2026): BitmapFactory decodes WebP on every Android version we support (supported-formats: WebP decode Android 4.0+, lossless and transparency 4.2.1+; our minSdk is 24) and
  // Bitmap.compress(PNG, ...) writes PNG, a lossless format (the quality argument is ignored). A Bitmap holds no EXIF, XMP or other metadata, so none is carried over. An animated WebP gives its first frame.
  // Note for android-qa (instrumented `STORY-001.copyIntake`, built as `IntakeEngine(context)`): a lossless WebP fixture comes back as a PNG whose decoded pixels equal the source pixels; the WebP is gone and the PNG name matches
  // ^[0-9a-f-]{36}$; a path outside files/inbox, a PNG or JPEG, a truncated WebP and a WebP over MAX_DECODE_PIXELS are refused (unsupported_type, unreadable, too_large) and leave no new file; a cap of N bytes with a PNG of N+1 leaves nothing.
  internal fun webpToPng(path: String, maxBytes: Long): Map<String, Any> {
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
      // Bitmap.compress does not pass an exception of the stream on: it stops and answers false (CI run of cad9431: the cap case came back `unreadable`). So the cap is read from the sink, not from an exception.
      if (sink.over) { target.delete(); return refuse("too_large") }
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

  /** The bytes of an inbox copy for the strip: only a file directly inside files/inbox; null for anything else. */
  internal fun readInbox(path: String): ByteArray? {
    val file = inboxFile(path) ?: return null
    return FileInputStream(file).use { it.readBytes() }
  }

  /** Removes one inbox copy; true when it is gone (or was never there), false when it is not an inbox file or could not be deleted. */
  internal fun removeInbox(path: String): Boolean {
    val file = inboxFile(path) ?: return true
    return !file.exists() || file.delete()
  }

  /** Every file of files/inbox: at app start and from the sign-out wipe. */
  internal fun sweepInbox() {
    inboxDir().listFiles()?.forEach { if (it.isFile) it.delete() }
  }
}
