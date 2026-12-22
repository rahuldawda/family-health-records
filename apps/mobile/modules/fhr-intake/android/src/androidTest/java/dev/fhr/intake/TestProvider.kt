package dev.fhr.intake

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException
import java.util.concurrent.ConcurrentHashMap

/**
 * A test content provider for the instrumented tests of IntakeEngine (STORY-001.copyIntake, S5-A7 L-A7-3). A case is the last path segment of the URI: its bytes, the display name the provider would
 * answer (a name like "../x") and the type it declares (a PDF declared as image/jpeg). A case whose key starts with "throw" makes openFile throw, as a provider with a revoked grant does.
 */
open class TestProvider : ContentProvider() {
  companion object {
    val bytes = ConcurrentHashMap<String, ByteArray>()
    val names = ConcurrentHashMap<String, String>()
    val types = ConcurrentHashMap<String, String>()
    fun reset() { bytes.clear(); names.clear(); types.clear() }
  }

  override fun onCreate(): Boolean = true

  override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
    val key = uri.lastPathSegment ?: throw FileNotFoundException("no case")
    if (key.startsWith("throw")) throw SecurityException("the grant was revoked")
    val data = bytes[key] ?: throw FileNotFoundException(key)
    val file = File.createTempFile("case-", ".bin", context!!.cacheDir)
    file.deleteOnExit()
    file.writeBytes(data)
    return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
  }

  override fun getType(uri: Uri): String? = types[uri.lastPathSegment]

  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor {
    val key = uri.lastPathSegment ?: ""
    return MatrixCursor(arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).apply {
      addRow(arrayOf<Any>(names[key] ?: key, (bytes[key]?.size ?: 0).toLong()))
    }
  }

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}

/** The same provider under the test package's own authority ("<package>.own"). */
class TestOwnProvider : TestProvider()
