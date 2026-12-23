package dev.fhr.keyboardinset

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FhrKeyboardInsetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrKeyboardInset")
    View(FhrKeyboardInsetView::class) {
      Events("onOverlap")
    }
  }
}
