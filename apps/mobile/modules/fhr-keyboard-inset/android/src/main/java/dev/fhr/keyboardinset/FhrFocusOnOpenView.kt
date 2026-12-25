package dev.fhr.keyboardinset

import android.content.Context
import android.view.View
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/** STORY-014: the box around a text field that opens ready to type. It draws nothing, leaves its children where React Native puts them, and is not a stop for TalkBack. */
class FhrFocusOnOpenView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val opening = KeyboardOnOpen(this)

  init {
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  fun setOpen(open: Boolean) = opening.setOpen(open)

  // ExpoView is a LinearLayout, which would measure and place the children itself
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) =
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    opening.attached()
  }

  override fun onDetachedFromWindow() {
    opening.detached()
    super.onDetachedFromWindow()
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus) opening.tryAsk()
  }
}
