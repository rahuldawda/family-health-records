package dev.fhr.pdf

import android.app.ActivityManager
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle
import android.os.Debug
import android.os.ParcelFileDescriptor
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

// The app's side of the PDF engines (ADR-010 D3). It hands temporary copies to the isolated service as descriptors and returns what the service wrote. It reads the app's own copy of a file only
// when JavaScript asks for it (the strip runs there, in Hermes, and its output is what is stored), and it only ever opens temporary files that it created itself for the service.
class FhrPdfModule : Module() {
  private val worker = Executors.newCachedThreadPool()
  private val temps: MutableSet<String> = Collections.synchronizedSet(HashSet())
  private val calls: MutableSet<ServiceCall> = ConcurrentHashMap.newKeySet()
  @Volatile private var sampler: Thread? = null
  @Volatile private var peakKb = 0
  @Volatile private var baseKb = 0

  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("no_context", "no context", null)

  override fun definition() = ModuleDefinition {
    Name("FhrPdf")

    AsyncFunction("inspect") { path: String, promise: Promise ->
      call(promise, Protocol.OP_INSPECT, path, Bundle(), MAX_ANSWER_BYTES) { outcome ->
        mapOf("isolated" to outcome.reply.getBoolean(Protocol.KEY_ISOLATED), "pid" to outcome.reply.getInt(Protocol.KEY_PID), "data" to Base64.encodeToString(outcome.data, Base64.NO_WRAP))
      }
    }

    AsyncFunction("render") { path: String, pageIndex: Int, width: Int, promise: Promise ->
      val extra = Bundle()
      extra.putInt(Protocol.KEY_PAGE, pageIndex)
      extra.putInt(Protocol.KEY_WIDTH, width)
      call(promise, Protocol.OP_RENDER, path, extra, MAX_PNG_BYTES) { outcome ->
        val png = File.createTempFile("engine-", ".png")
        FileOutputStream(png).use { it.write(outcome.data) }
        temps.add(png.path)
        mapOf(
          "isolated" to outcome.reply.getBoolean(Protocol.KEY_ISOLATED),
          "width" to outcome.reply.getInt(Protocol.KEY_RENDER_W),
          "height" to outcome.reply.getInt(Protocol.KEY_RENDER_H),
          "nonBlank" to outcome.reply.getBoolean(Protocol.KEY_NON_BLANK),
          "path" to png.path,
        )
      }
    }

    // STORY-134: the pixels of a page picture this module drew, four bytes each (red, green, blue, alpha), row after row. The rows of a report are found in them by packages/core (review/strip.ts); nothing is read from
    // them here, and nothing is written to disk.
    AsyncFunction("pixels") { path: String ->
      val bitmap = pagePicture(path)
      try {
        val out = ByteBuffer.allocate(bitmap.byteCount)
        bitmap.copyPixelsToBuffer(out)
        out.array()
      } finally {
        bitmap.recycle()
      }
    }
    // STORY-134: parts of a page picture as PNGs in Base64, in the order asked for. `rects` holds x, y, width and height of each part, in pixels of the picture. Kept in memory only.
    AsyncFunction("cut") { path: String, rects: List<Int> ->
      if (rects.size % 4 != 0 || rects.size > MAX_CUTS * 4) throw CodedException("bad_rect", "bad parts", null)
      val bitmap = pagePicture(path)
      try {
        rects.chunked(4).map { (x, y, w, h) ->
          if (x < 0 || y < 0 || w < 1 || h < 1 || x > bitmap.width - w || y > bitmap.height - h) throw CodedException("bad_rect", "outside the picture", null)
          val part = Bitmap.createBitmap(bitmap, x, y, w, h)
          try {
            val png = ByteArrayOutputStream()
            part.compress(Bitmap.CompressFormat.PNG, 100, png)
            Base64.encodeToString(png.toByteArray(), Base64.NO_WRAP)
          } finally {
            if (part !== bitmap) part.recycle()
          }
        }
      } finally {
        bitmap.recycle()
      }
    }
    // STORY-126: `path` is a temporary copy of the picture's own bytes, `numbers` are those of PictureSpec; the answer is the new JPEG.
    AsyncFunction("shrinkPicture") { path: String, numbers: List<Int>, promise: Promise ->
      val extra = Bundle()
      extra.putIntArray(Protocol.KEY_PICTURE, numbers.toIntArray())
      callFor(promise, Protocol.OP_PICTURE, path, extra, MAX_PICTURE_BYTES) { outcome -> Base64.encodeToString(outcome.data, Base64.NO_WRAP) }
    }

    AsyncFunction("stop") {
      calls.toList().forEach { it.cancel("timeout") }
    }

    // Temporary copies: created here, so the service is only ever asked about files this module made; removed when JavaScript is done with them.
    AsyncFunction("createTemp") { base64: String ->
      val file = File.createTempFile("engine-", ".pdf")
      FileOutputStream(file).use { it.write(Base64.decode(base64, Base64.DEFAULT)) }
      temps.add(file.path)
      file.path
    }
    AsyncFunction("removeTemp") { path: String ->
      if (temps.remove(path)) File(path).delete()
      Unit
    }
    // The app's own copy of a file, for the strip: only a file inside the intake folder (files/inbox, where picked files are copied) or a temporary copy made here. Base64 because the bridge here
    // moves strings; a faster path is a later measurement (D4).
    AsyncFunction("readFile") { path: String ->
      if (!mayRead(path)) throw CodedException("bad_pdf", "not an intake file", null)
      FileInputStream(path).use { Base64.encodeToString(it.readBytes(), Base64.NO_WRAP) }
    }

    // Removes leftover temporary copies (a crash or a kill can leave them): at module start, and JavaScript calls it at sign-out.
    AsyncFunction("sweepTemps") {
      sweepLeftovers()
      Unit
    }

    // Measurements for the CI-emulator self-test (D4a): what the device is, the peak memory of this process during a run, and whether the system had to step in. Only in the E2E build.
    AsyncFunction("deviceInfo") {
      requireSelfTest()
      val fp = Build.FINGERPRINT
      val emulator = fp.startsWith("generic") || fp.contains("emulator") || Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish")
      mapOf("emulator" to emulator, "abi" to (Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"))
    }
    AsyncFunction("startMemorySampling") {
      requireSelfTest()
      stopSampler()
      baseKb = currentPssKb()
      peakKb = baseKb
      val t = Thread {
        while (!Thread.currentThread().isInterrupted) {
          val now = currentPssKb()
          if (now > peakKb) peakKb = now
          try { Thread.sleep(50) } catch (e: InterruptedException) { break }
        }
      }
      sampler = t
      t.start()
      Unit
    }
    AsyncFunction("stopMemorySampling") {
      requireSelfTest()
      stopSampler()
      val now = currentPssKb()
      if (now > peakKb) peakKb = now
      mapOf("baseMb" to baseKb / 1024.0, "peakMb" to peakKb / 1024.0)
    }
    AsyncFunction("processHealth") {
      requireSelfTest()
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      val anr = am.processesInErrorState?.any { it.condition == ActivityManager.ProcessErrorStateInfo.NOT_RESPONDING && it.processName == context.packageName } ?: false
      mapOf("anr" to anr, "lowMemory" to info.lowMemory)
    }
    // The self-test's report (numbers, codes and fixture names only). The caller is the CI-only self-test; the file name is fixed.
    AsyncFunction("writeReport") { json: String ->
      requireSelfTest()
      FileOutputStream(File(context.getFilesDir(), "engines-report.json")).use { it.write(json.toByteArray(Charsets.UTF_8)) }
      Unit
    }

    OnCreate { sweepLeftovers() }

    OnDestroy {
      stopSampler()
      calls.toList().forEach { it.cancel(Protocol.CRASH) }
      worker.shutdownNow()
    }
  }

  /** True for a file in the intake folder (canonical path, so `..` and links do not escape it) or a temporary copy this module made. */
  private fun mayRead(path: String): Boolean {
    if (temps.contains(path)) return true
    return try {
      val inbox = File(context.getFilesDir(), "inbox").canonicalPath + File.separator
      File(path).canonicalPath.startsWith(inbox)
    } catch (e: Exception) {
      false
    }
  }

  /** A page picture this module drew (`render`), read back at its own size. Only its own temporary files are ever opened. */
  private fun pagePicture(path: String): Bitmap {
    if (!temps.contains(path) || !path.endsWith(".png")) throw CodedException("bad_pdf", "not a page picture", null)
    val options = BitmapFactory.Options()
    options.inPreferredConfig = Bitmap.Config.ARGB_8888
    options.inScaled = false
    return BitmapFactory.decodeFile(path, options) ?: throw CodedException("bad_pdf", "not a page picture", null)
  }

  /** Deletes `engine-*` files in the temporary folder that no running call owns: they can hold the text and page images of a report. */
  private fun sweepLeftovers() {
    val dir = File(System.getProperty("java.io.tmpdir") ?: return)
    val live = synchronized(temps) { temps.toSet() }
    dir.listFiles()?.forEach { f ->
      if (f.isFile && f.name.startsWith("engine-") && !live.contains(f.path)) f.delete()
    }
  }

  /** The self-test functions work only in the E2E build, whose manifest carries the marker the E2E config plugin adds. */
  private fun requireSelfTest() {
    val allowed = try {
      val info = context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
      info.metaData?.getBoolean(META_SELFTEST, false) ?: false
    } catch (e: Exception) {
      false
    }
    if (!allowed) throw CodedException("not_allowed", "not an E2E build", null)
  }

  private fun currentPssKb(): Int {
    val info = Debug.MemoryInfo()
    Debug.getMemoryInfo(info)
    return info.totalPss
  }

  private fun stopSampler() {
    sampler?.interrupt()
    sampler = null
  }

  /** Runs one service call on a worker thread and settles the promise: the module's own code never throws into the bridge, faults leave as codes. */
  private fun call(promise: Promise, op: Int, path: String, extra: Bundle, maxBytes: Int, shape: (Outcome) -> Map<String, Any>) = callFor(promise, op, path, extra, maxBytes, shape)
  private fun callFor(promise: Promise, op: Int, path: String, extra: Bundle, maxBytes: Int, shape: (Outcome) -> Any) {
    worker.execute {
      if (!temps.contains(path)) { promise.reject("bad_pdf", "not a temporary copy", null); return@execute }
      val serviceCall = ServiceCall(context)
      calls.add(serviceCall)
      try {
        val input = ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY)
        val outcome = serviceCall.run(op, input, extra, maxBytes)
        if (outcome.status == Protocol.OK) promise.resolve(shape(outcome)) else promise.reject(outcome.status, outcome.status, null)
      } catch (e: OutOfMemoryError) {
        promise.reject(Protocol.OOM, Protocol.OOM, null)
      } catch (e: Exception) {
        promise.reject(Protocol.CRASH, Protocol.CRASH, null)
      } finally {
        calls.remove(serviceCall)
      }
    }
  }

  private companion object {
    const val MAX_ANSWER_BYTES = 32 * 1024 * 1024 // about 18 bytes a character: 200 dense pages are under 20 MB (security review of #74, L-74-3)
    const val META_SELFTEST = "dev.fhr.pdf.selftest"
    const val MAX_PICTURE_BYTES = 32 * 1024 * 1024
    const val MAX_PNG_BYTES = 64 * 1024 * 1024
    const val MAX_CUTS = 400 // rows and headings of one page, with room to spare
  }
}
