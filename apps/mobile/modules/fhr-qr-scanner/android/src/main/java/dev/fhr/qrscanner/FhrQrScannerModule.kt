package dev.fhr.qrscanner

import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The invite QR scanner (STORY-067 AC10): Google's code scanner. Play services draws the screen and uses the camera; the app gets only the text of one QR code
// and needs no camera permission. Nothing is logged or kept here: the text holds the invite token (AC13).
// Rejection codes: "cancelled" (the person closed the scanner), "unavailable" (everything else).
class FhrQrScannerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrQrScanner")

    AsyncFunction("scan") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("unavailable", "no activity", null)
        return@AsyncFunction
      }
      try {
        val options = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        val scanner = GmsBarcodeScanning.getClient(activity, options)
        scanner.startScan()
          .addOnSuccessListener { barcode ->
            val text = barcode.rawValue
            if (text == null) promise.reject("unavailable", "no text", null) else promise.resolve(text)
          }
          .addOnCanceledListener { promise.reject("cancelled", "cancelled", null) }
          .addOnFailureListener {
            // the usual first-use reason is that Play services has not fetched the scanner yet: ask for it, so the next try can work
            ModuleInstall.getClient(activity).installModules(ModuleInstallRequest.newBuilder().addApi(scanner).build())
            promise.reject("unavailable", "scanner failed", null) // never the exception's own message
          }
      } catch (e: Exception) {
        promise.reject("unavailable", "scanner failed", null)
      }
    }
  }
}
