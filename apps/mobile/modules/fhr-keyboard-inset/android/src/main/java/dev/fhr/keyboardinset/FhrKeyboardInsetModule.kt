package dev.fhr.keyboardinset

import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FhrKeyboardInsetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrKeyboardInset")
    View(FhrKeyboardInsetView::class) {
      Events("onOverlap")
    }
    AsyncFunction("showKeyboard") { field: View -> showKeyboardWhenReady(field) }.runOnQueue(Queues.MAIN)
  }
}
