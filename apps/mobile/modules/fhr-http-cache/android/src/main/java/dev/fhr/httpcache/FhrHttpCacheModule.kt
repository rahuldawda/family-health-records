package dev.fhr.httpcache

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The sign-out half (STORY-080): deletes the http-cache folder. With the client built without a disk cache the folder should never exist; this is the guarantee for what an older build left, and a second line
// if a later library puts its own client in front. A code only in any error.
class FhrHttpCacheModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrHttpCache")

    AsyncFunction("purge") {
      val cacheDir = (appContext.reactContext ?: throw CodedException("no_context", "no context", null)).cacheDir
      if (!HttpCachePurge.purge(cacheDir)) throw CodedException("io_failed", "io failed", null)
    }
  }
}
