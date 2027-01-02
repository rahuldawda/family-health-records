package dev.fhr.pdf

import android.app.Service
import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Message
import android.os.Messenger
import android.os.ParcelFileDescriptor
import android.os.Process
import io.legere.pdfiumandroid.PdfiumCore
import io.legere.pdfiumandroid.api.Config
import io.legere.pdfiumandroid.api.LoggerInterface
import io.legere.pdfiumandroid.api.PdfPasswordException
import java.io.BufferedOutputStream
import java.io.DataOutputStream
import java.io.IOException

// The isolated PDFium service (ADR-010 D3). Declared android:isolatedProcess="true" and not exported in the manifest. It reads the PDF through the file descriptor it is handed (never a path of its
// own choosing) and writes its answer to the descriptor it is handed. It has no network, no permission and no access to the app's session, files or keys; it does not log values.
class PdfiumService : Service() {
  private lateinit var worker: HandlerThread
  private lateinit var messenger: Messenger

  override fun onCreate() {
    super.onCreate()
    worker = HandlerThread("pdfium-worker").also { it.start() }
    messenger = Messenger(object : Handler(worker.looper) {
      override fun handleMessage(msg: Message) { answer(msg) }
    })
  }

  override fun onBind(intent: Intent?): IBinder = messenger.binder

  override fun onDestroy() {
    worker.quitSafely()
    super.onDestroy()
    // The app let go (Cancel, a time limit, or the answer was taken): a decoder that is still at work cannot be asked to stop, so its process ends here. This process does nothing else.
    Process.killProcess(Process.myPid())
  }

  private fun answer(msg: Message) {
    val replyTo = msg.replyTo ?: return
    val data = msg.data
    data.classLoader = ParcelFileDescriptor::class.java.classLoader
    @Suppress("DEPRECATION") val input = data.getParcelable<ParcelFileDescriptor>(Protocol.KEY_IN)
    @Suppress("DEPRECATION") val output = data.getParcelable<ParcelFileDescriptor>(Protocol.KEY_OUT)
    val result = Bundle()
    var status = Protocol.CRASH
    try {
      if (input != null && output != null) {
        status = when (msg.what) {
          Protocol.OP_INSPECT -> inspect(input, output)
          Protocol.OP_RENDER -> render(input, output, data.getInt(Protocol.KEY_PAGE), data.getInt(Protocol.KEY_WIDTH), result)
          Protocol.OP_PICTURE -> picture(input, output, data.getIntArray(Protocol.KEY_PICTURE))
          else -> Protocol.CRASH
        }
      }
    } catch (e: OutOfMemoryError) {
      status = Protocol.OOM
    } catch (e: PdfPasswordException) {
      status = Protocol.PASSWORD
    } catch (e: IOException) {
      status = Protocol.BAD_PDF
    } catch (e: Throwable) {
      status = Protocol.CRASH
    } finally {
      closeQuietly(input)
      closeQuietly(output) // the reader on the other side sees the end of the stream
    }
    result.putString(Protocol.KEY_STATUS, status)
    result.putBoolean(Protocol.KEY_ISOLATED, isIsolatedProcess())
    result.putInt(Protocol.KEY_PID, Process.myPid()) // so the self-test can show whether each call got a fresh process
    val reply = Message.obtain(null, Protocol.REPLY)
    reply.data = result
    try { replyTo.send(reply) } catch (e: Exception) { /* the app went away: nothing to tell */ }
    // One call, one process (ADR-010 D3.2): the service ends itself once the reply is queued. The pipe was closed above and the reply is a Binder transaction already handed over; the short delay is
    // only a margin so that nothing in flight is lost. The app reads the end of the process after a reply as normal (ServiceCall keeps the first status it was given).
    Handler(worker.looper).postDelayed({ Process.killProcess(Process.myPid()) }, END_DELAY_MS)
  }

  /** Page count, then for each page its size in points, its character count and each character with its box (left, right, bottom, top). */
  private fun inspect(input: ParcelFileDescriptor, output: ParcelFileDescriptor): String {
    val core = PdfiumCore(config = Config(logger = SilentLogger))
    DataOutputStream(BufferedOutputStream(ParcelFileDescriptor.AutoCloseOutputStream(output), 1 shl 16)).use { out ->
      core.newDocument(input).use { doc ->
        val count = doc.getPageCount()
        out.writeInt(count)
        for (index in 0 until count) {
          val page = doc.openPage(index) ?: throw IOException()
          page.use { p ->
            out.writeDouble(p.getPageWidthPoint().toDouble())
            out.writeDouble(p.getPageHeightPoint().toDouble())
            p.openTextPage().use { text ->
              val n = text.textPageCountChars()
              out.writeInt(if (n < 0) 0 else n)
              for (k in 0 until (if (n < 0) 0 else n)) {
                val box = text.textPageGetCharBox(k)
                out.writeChar(text.textPageGetUnicode(k).code)
                out.writeFloat(box?.left ?: 0f)
                out.writeFloat(box?.right ?: 0f)
                out.writeFloat(box?.bottom ?: 0f)
                out.writeFloat(box?.top ?: 0f)
              }
            }
          }
        }
      }
    }
    return Protocol.OK
  }

  /** Renders one page to a PNG written to the output descriptor; the reply holds its size and whether anything but white was drawn. */
  private fun render(input: ParcelFileDescriptor, output: ParcelFileDescriptor, pageIndex: Int, width: Int, result: Bundle): String {
    val core = PdfiumCore(config = Config(logger = SilentLogger))
    core.newDocument(input).use { doc ->
      val page = doc.openPage(pageIndex) ?: throw IOException()
      page.use { p ->
        val pw = p.getPageWidthPoint().coerceAtLeast(1)
        val ph = p.getPageHeightPoint().coerceAtLeast(1)
        val w = width.coerceIn(1, Protocol.MAX_RENDER_WIDTH)
        val h = ((w.toLong() * ph) / pw).toInt().coerceAtLeast(1)
        if (h > Protocol.MAX_RENDER_HEIGHT || w.toLong() * h * 4 > Protocol.MAX_BITMAP_BYTES) return Protocol.OOM
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        try {
          p.renderPageBitmap(bitmap, 0, 0, w, h)
          val pixels = IntArray(w)
          var nonBlank = false
          var y = 0
          while (y < h && !nonBlank) {
            bitmap.getPixels(pixels, 0, w, 0, y, w, 1)
            for (px in pixels) if (px != -1) { nonBlank = true; break }
            y += 4
          }
          ParcelFileDescriptor.AutoCloseOutputStream(output).use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
          result.putInt(Protocol.KEY_RENDER_W, w)
          result.putInt(Protocol.KEY_RENDER_H, h)
          result.putBoolean(Protocol.KEY_NON_BLANK, nonBlank)
        } finally {
          bitmap.recycle()
        }
      }
    }
    return Protocol.OK
  }

  /** STORY-126: one picture of a PDF, written again as a smaller JPEG. The decoder is Android's own; it runs here because the picture comes from a file nobody vouches for. */
  private fun picture(input: ParcelFileDescriptor, output: ParcelFileDescriptor, numbers: IntArray?): String {
    val spec = PictureSpec.of(numbers) ?: return Protocol.BAD_PDF
    val bytes = ParcelFileDescriptor.AutoCloseInputStream(input).use { it.readBytes() }
    val jpeg = PictureWork.shrink(bytes, spec) ?: return Protocol.BAD_PDF
    ParcelFileDescriptor.AutoCloseOutputStream(output).use { it.write(jpeg) }
    return Protocol.OK
  }

  private companion object {
    const val END_DELAY_MS = 300L
  }

  private fun isIsolatedProcess(): Boolean =
    try { Process.isIsolated() } catch (e: Throwable) { false }

  private fun closeQuietly(fd: ParcelFileDescriptor?) {
    try { fd?.close() } catch (e: IOException) { /* already closed */ }
  }
}

/** The binding logs with the exception it caught; the service logs nothing, so no value of a file can reach the log. */
internal object SilentLogger : LoggerInterface {
  override fun d(tag: String, message: String?) = Unit
  override fun e(tag: String, t: Throwable?, message: String?) = Unit
}
