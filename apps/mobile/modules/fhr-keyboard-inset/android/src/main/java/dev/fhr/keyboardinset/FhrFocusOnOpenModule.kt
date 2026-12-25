package dev.fhr.keyboardinset

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FhrFocusOnOpenModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrFocusOnOpen")
    View(FhrFocusOnOpenView::class) {
      Prop("open") { view: FhrFocusOnOpenView, open: Boolean -> view.setOpen(open) }
    }
  }
}
