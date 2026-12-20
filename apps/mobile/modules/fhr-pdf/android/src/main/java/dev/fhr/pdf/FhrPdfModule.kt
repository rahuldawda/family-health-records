package dev.fhr.pdf

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.Debug
import android.os.ParcelFileDescriptor
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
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
        mapOf("isolated" to outcome.reply.getBoolean(Protocol.KEY_ISOLATED), "data" to Base64.encodeToString(outcome.data, Base64.NO_WRAP))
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
    // The app's own copy of a file, for the strip. Base64 because the bridge here moves strings; a faster path is a later measurement (D4).
    AsyncFunction("readFile") { path: String ->
      FileInputStream(path).use { Base64.encodeToString(it.readBytes(), Base64.NO_WRAP) }
    }

    // Measurements for the CI-emulator self-test (D4a): what the device is, the peak memory of this process during a run, and whether the system had to step in.
    AsyncFunction("deviceInfo") {
      val fp = Build.FINGERPRINT
      val emulator = fp.startsWith("generic") || fp.contains("emulator") || Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish")
      mapOf("emulator" to emulator, "abi" to (Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"))
    }
    AsyncFunction("startMemorySampling") {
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
      stopSampler()
      val now = currentPssKb()
      if (now > peakKb) peakKb = now
      mapOf("baseMb" to baseKb / 1024.0, "peakMb" to peakKb / 1024.0)
    }
    AsyncFunction("processHealth") {
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      val anr = am.processesInErrorState?.any { it.condition == ActivityManager.ProcessErrorStateInfo.NOT_RESPONDING && it.processName == context.packageName } ?: false
      mapOf("anr" to anr, "lowMemory" to info.lowMemory)
    }
    // The self-test's report (numbers, codes and fixture names only). The caller is the CI-only self-test; the file name is fixed.
    AsyncFunction("writeReport") { json: String ->
      FileOutputStream(File(context.getFilesDir(), "engines-report.json")).use { it.write(json.toByteArray(Charsets.UTF_8)) }
      Unit
    }

    OnDestroy {
      stopSampler()
      calls.toList().forEach { it.cancel(Protocol.CRASH) }
      worker.shutdownNow()
    }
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
  private fun call(promise: Promise, op: Int, path: String, extra: Bundle, maxBytes: Int, shape: (Outcome) -> Map<String, Any>) {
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
    const val MAX_ANSWER_BYTES = 256 * 1024 * 1024
    const val MAX_PNG_BYTES = 64 * 1024 * 1024
  }
}
