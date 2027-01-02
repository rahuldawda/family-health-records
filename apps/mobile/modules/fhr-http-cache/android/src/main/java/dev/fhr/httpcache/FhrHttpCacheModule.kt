package dev.fhr.httpcache

import com.facebook.drawee.backends.pipeline.Fresco
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The sign-out half (STORY-080): deletes the http-cache folder. With the client built without a disk cache the folder should never exist; this is the guarantee for what an older build left, and a second line
// if a later library puts its own client in front. A code only in any error.
// It also empties the picture pipeline's memory: a report page, and the rows cut from it (STORY-134), would otherwise stay decoded in memory until something pushed them out. Nothing of them is on disk (Fresco
// writes only network pictures there). First, so that a folder that cannot be deleted does not keep the pictures.
class FhrHttpCacheModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrHttpCache")

    AsyncFunction("purge") {
      if (Fresco.hasBeenInitialized()) Fresco.getImagePipeline().clearMemoryCaches()
      val cacheDir = (appContext.reactContext ?: throw CodedException("no_context", "no context", null)).cacheDir
      if (!HttpCachePurge.purge(cacheDir)) throw CodedException("io_failed", "io failed", null)
    }
  }
}
