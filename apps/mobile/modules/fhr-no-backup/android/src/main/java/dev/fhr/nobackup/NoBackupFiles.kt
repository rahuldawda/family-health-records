package dev.fhr.nobackup

import java.io.File
import java.io.IOException

// Plain java.io inside the no-backup folder, for the offline store's few files (the database, its journal files, the wipe marker). expo-file-system cannot be used here: its permission check gives read and write only under the
// app's files and cache folders, and for any other path asks File.canWrite(), which is false for a file that does not exist yet (so the wipe marker could never be created and the sign-out wipe never ran).
// Only a BARE file name is accepted: no separator, no `..`, no NUL. Nothing is logged and an error never carries a name or a path.
internal class NoBackupFiles(private val dir: File) {
  class BadName : IllegalArgumentException("bad_name")
  class Failed : IOException("io_failed")

  private fun fileFor(name: String): File {
    if (name.isEmpty() || name.length > 255 || name == "." || name == ".." || name.any { it == '/' || it == '\\' || it == '\u0000' }) throw BadName()
    return File(dir, name)
  }

  fun writeText(name: String, text: String) {
    val file = fileFor(name)
    try {
      dir.mkdirs()
      file.writeText(text, Charsets.UTF_8)
    } catch (e: IOException) {
      throw Failed()
    } catch (e: SecurityException) {
      throw Failed()
    }
  }

  fun exists(name: String): Boolean {
    val file = fileFor(name)
    return try { file.isFile } catch (e: SecurityException) { throw Failed() }
  }

  /** True when the file is gone afterwards (also when it was never there). */
  fun remove(name: String) {
    val file = fileFor(name)
    try {
      if (file.exists() && !file.delete()) throw Failed()
    } catch (e: SecurityException) {
      throw Failed()
    }
  }

  /** The names of the regular files in the folder. */
  fun list(): List<String> = try {
    dir.listFiles()?.filter { it.isFile }?.map { it.name } ?: emptyList()
  } catch (e: SecurityException) {
    throw Failed()
  }
}
