package dev.fhr.httpcache

import java.io.File

// React Native's default OkHttp client keeps a 10 MB disk cache in <cacheDir>/http-cache (OkHttpClientProvider.kt, createClientBuilder(context, cacheSize)); OkHttp stores any 200 GET that carries no `no-store`,
// so a PostgREST read would sit there as plain text. The app builds its client without that cache (NoDiskCacheClientFactory), so nothing new is written; this removes what an earlier build left, once at start-up,
// and again at sign-out. Only the one folder is touched, never anything else in the cache dir. Nothing is logged: a folder's contents are not described anywhere.
internal object HttpCachePurge {
  const val DIR_NAME = "http-cache"

  /** True when the folder is gone afterwards (also when it never existed). */
  fun purge(cacheDir: File?): Boolean {
    if (cacheDir == null) return false
    val dir = File(cacheDir, DIR_NAME)
    return try {
      !dir.exists() || dir.deleteRecursively() || !dir.exists()
    } catch (e: SecurityException) {
      false
    }
  }
}
