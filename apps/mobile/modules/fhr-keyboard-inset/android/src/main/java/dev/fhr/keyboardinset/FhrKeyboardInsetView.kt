package dev.fhr.keyboardinset

import android.content.Context
import android.os.Build
import android.view.ViewTreeObserver
import android.view.WindowInsets
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/**
 * STORY-014 AC-2. Edge to edge, neither the activity's window nor a React Native Modal's dialog window is resized for the keyboard (adjustResize only delivers the insets), and React Native sends no
 * keyboard event for a dialog's window. This view reads the insets of its own window and reports how much of its own area the keyboard covers. Where the system does resize the window, that is nothing.
 */
class FhrKeyboardInsetView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onOverlap by EventDispatcher()
  private var last = 0
  private val check = ViewTreeObserver.OnPreDrawListener {
    report()
    true
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    viewTreeObserver.addOnPreDrawListener(check)
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnPreDrawListener(check)
    super.onDetachedFromWindow()
  }

  override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
    invalidate() // a draw pass follows, and with it the check above, after layout
    return super.onApplyWindowInsets(insets)
  }

  private fun report() {
    // Before Android 11 the system still resizes the window itself
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val keyboard = rootWindowInsets?.getInsets(WindowInsets.Type.ime())?.bottom ?: 0
    var covered = 0
    if (keyboard > 0) {
      val at = IntArray(2)
      getLocationInWindow(at)
      covered = maxOf(0, at[1] + height - (rootView.height - keyboard))
    }
    if (covered == last) return
    last = covered
    onOverlap(mapOf("height" to (covered / resources.displayMetrics.density).toDouble()))
  }
}
