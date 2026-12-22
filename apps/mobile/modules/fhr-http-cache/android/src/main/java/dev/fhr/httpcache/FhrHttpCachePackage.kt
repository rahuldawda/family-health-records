package dev.fhr.httpcache

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

// Runs in Application.onCreate (Expo's ApplicationLifecycleDispatcher), before React Native makes its first network client (that happens when JS first makes a request): sets the no-disk-cache
// client factory and deletes an http-cache folder an earlier build left. The autolinker finds this class by its name ending in Package.kt and its import of expo.modules.core.interfaces.Package.
class FhrHttpCachePackage : Package {
  override fun createApplicationLifecycleListeners(context: Context?): List<ApplicationLifecycleListener> = listOf(
    object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        OkHttpClientProvider.setOkHttpClientFactory(NoDiskCacheClientFactory())
        HttpCachePurge.purge(application.cacheDir)
      }
    },
  )
}
