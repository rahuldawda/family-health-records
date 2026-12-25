package dev.fhr.keyboardinset

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FhrScrollOverFieldModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FhrScrollOverField")
    View(FhrScrollOverFieldView::class) {}
  }
}
