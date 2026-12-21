package dev.fhr.pdf

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.ParcelFileDescriptor
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** What one call to the isolated service came to: a status word (Protocol.OK or a fault code), what the service wrote to its pipe, and what it says about itself. */
internal class Outcome(val status: String, val data: ByteArray, val reply: Bundle)

/**
 * One call = one bind = one fresh isolated process, thrown away at the end, so nothing a hostile file did in the service lives on into the next call. The PDF is handed over as a read-only descriptor
 * and the answer comes back over a pipe (a Binder transaction is limited to about 1 MB, a page of text is not). A service that dies (a PDFium crash) ends the call with the status "crash".
 */
internal class ServiceCall(private val context: Context) {
  private val done = CountDownLatch(1)
  @Volatile private var status: String? = null
  @Volatile private var replyData: Bundle = Bundle()
  @Volatile private var cancelled = false
  @Volatile private var connection: ServiceConnection? = null

  fun cancel(code: String) {
    cancelled = true
    finish(code)
  }

  private fun finish(code: String) {
    if (status == null) status = code
    done.countDown()
  }

  fun run(op: Int, input: ParcelFileDescriptor, extra: Bundle, maxBytes: Int): Outcome {
    val pipe = ParcelFileDescriptor.createPipe()
    val readSide = pipe[0]
    val writeSide = pipe[1]
    val sink = ByteArrayOutputStream()
    var overflow = false
    val reader = Thread {
      try {
        ParcelFileDescriptor.AutoCloseInputStream(readSide).use { stream ->
          val buffer = ByteArray(1 shl 16)
          while (true) {
            val n = stream.read(buffer)
            if (n < 0) break
            if (sink.size() + n > maxBytes) { overflow = true; break }
            sink.write(buffer, 0, n)
          }
        }
      } catch (e: IOException) {
        // a closed pipe ends the read; the status decides what it means
      }
    }
    reader.start()

    val replies = Messenger(object : Handler(Looper.getMainLooper()) {
      override fun handleMessage(msg: Message) {
        if (msg.what == Protocol.REPLY) { replyData = msg.data; finish(msg.data.getString(Protocol.KEY_STATUS) ?: Protocol.CRASH) }
      }
    })
    val conn = object : ServiceConnection {
      override fun onServiceConnected(name: ComponentName, binder: IBinder) {
        try {
          val request = Message.obtain(null, op)
          request.replyTo = replies
          val body = Bundle(extra)
          body.putParcelable(Protocol.KEY_IN, input)
          body.putParcelable(Protocol.KEY_OUT, writeSide)
          request.data = body
          Messenger(binder).send(request)
        } catch (e: Exception) {
          finish(Protocol.CRASH)
        } finally {
          try { writeSide.close() } catch (e: IOException) { /* the service holds its own copy */ }
        }
      }
      override fun onServiceDisconnected(name: ComponentName) { finish(Protocol.CRASH) }
      override fun onBindingDied(name: ComponentName) { finish(Protocol.CRASH) }
      override fun onNullBinding(name: ComponentName) { finish(Protocol.CRASH) }
    }
    connection = conn
    try {
      val bound = context.bindService(Intent(context, PdfiumService::class.java), conn, Context.BIND_AUTO_CREATE)
      if (!bound) finish(Protocol.CRASH)
      done.await(10, TimeUnit.MINUTES)
      if (status == null) finish("timeout")
    } finally {
      try { context.unbindService(conn) } catch (e: IllegalArgumentException) { /* not bound */ }
      try { writeSide.close() } catch (e: IOException) { /* closed above */ }
      reader.join(5_000)
    }
    val code = if (overflow && status == Protocol.OK) Protocol.OOM else status ?: Protocol.CRASH
    return Outcome(code, sink.toByteArray(), replyData)
  }
}
