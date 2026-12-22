package dev.fhr.httpcache

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// STORY-080: the http-cache folder is removed with everything in it, and nothing next to it is touched. Synthetic bytes only.
class HttpCachePurgeTest {
  private fun tempCacheDir(): File = Files.createTempDirectory("fhr-cache").toFile().also { it.deleteOnExit() }

  @Test fun `STORY-080 purge removes the http-cache folder and its files`() {
    val cacheDir = tempCacheDir()
    val http = File(cacheDir, "http-cache").also { it.mkdirs() }
    File(http, "journal").writeText("synthetic")
    File(http, "0123456789abcdef.0").writeText("synthetic")
    File(http, "nested").mkdirs()
    assertTrue(HttpCachePurge.purge(cacheDir))
    assertFalse(http.exists())
  }

  @Test fun `STORY-080 purge leaves other files in the cache folder alone`() {
    val cacheDir = tempCacheDir()
    File(cacheDir, "http-cache").mkdirs()
    val other = File(cacheDir, "engine-keep").also { it.writeText("synthetic") }
    assertTrue(HttpCachePurge.purge(cacheDir))
    assertTrue(other.exists())
  }

  @Test fun `STORY-080 purge with no http-cache folder is a success, and a null cache dir is a failure`() {
    assertTrue(HttpCachePurge.purge(tempCacheDir()))
    assertFalse(HttpCachePurge.purge(null))
  }
}
