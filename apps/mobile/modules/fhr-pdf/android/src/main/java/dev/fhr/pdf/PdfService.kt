package dev.fhr.pdf
import android.os.ParcelFileDescriptor
class PdfService {
  fun open(fd: ParcelFileDescriptor): String = try { "ok" } catch (e: OutOfMemoryError) { "oom" } catch (e: Exception) { "crash" }
  val codes = listOf("oom", "crash", "password", "bad_pdf")
}
