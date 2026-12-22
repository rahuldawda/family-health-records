package dev.fhr.httpcache

import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import okhttp3.OkHttpClient

// The client every React Native request goes through (fetch, XMLHttpRequest, expo/fetch and Fresco's image pipeline all ask OkHttpClientProvider for it). OkHttpClientProvider.createClient(context) returns
// this factory's client when one is set (OkHttpClientProvider.kt:46-48) and so never reaches createClientBuilder(context), the only place the disk cache is attached. The parameterless
// createClientBuilder() is RN's own builder (no timeouts, the cookie jar container) without the cache, so nothing else about the client changes.
internal class NoDiskCacheClientFactory : OkHttpClientFactory {
  override fun createNewNetworkModuleClient(): OkHttpClient = build()

  companion object {
    fun build(): OkHttpClient = OkHttpClientProvider.createClientBuilder().build()
  }
}
