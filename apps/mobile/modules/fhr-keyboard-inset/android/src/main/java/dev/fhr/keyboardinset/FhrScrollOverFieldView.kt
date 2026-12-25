package dev.fhr.keyboardinset

import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs

/**
 * STORY-009, STORY-014: the box around a text field, so that a swipe up or down that starts on the field scrolls the page.
 * React Native's ReactEditText asks every parent, on DOWN, not to take the gesture, and takes that back only when the text can
 * scroll in no direction: a one-line field with words wider than itself kept every swipe. This box takes it back for a swipe
 * that is more up-down than sideways, unless the field is being edited and its own text can still move the way of the
 * swipe: at the end of a long text a swipe up scrolls the page, at its start a swipe down does (design section 166). A sideways
 * drag, a tap, a long press and what follows it stay with the field. It draws nothing and is not a stop for TalkBack.
 */
class FhrScrollOverFieldView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val slop = ViewConfiguration.get(context).scaledTouchSlop
  private var downX = 0f
  private var downY = 0f
  private var decided = false
  private var toPage = false

  init {
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    when (ev.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        downX = ev.x
        downY = ev.y
        decided = false
        toPage = false
      }
      MotionEvent.ACTION_MOVE -> if (!decided) {
        val dx = abs(ev.x - downX)
        val rise = ev.y - downY // below 0: the finger moves up
        val dy = abs(rise)
        if (dx > slop || dy > slop) {
          decided = true
          // after a long press the finger is selecting words
          toPage = dy > dx && ev.eventTime - ev.downTime < ViewConfiguration.getLongPressTimeout() && !fieldScrolls(rise)
          if (toPage) super.requestDisallowInterceptTouchEvent(false)
        }
      }
    }
    return super.dispatchTouchEvent(ev)
  }

  // the field may ask again while the finger moves: not once the swipe is the page's
  override fun requestDisallowInterceptTouchEvent(disallowIntercept: Boolean) {
    if (disallowIntercept && toPage) return
    super.requestDisallowInterceptTouchEvent(disallowIntercept)
  }

  /** The field is being edited and its text can still move the way the finger goes (a finger going up moves the text on towards its end). */
  private fun fieldScrolls(rise: Float): Boolean {
    val field = findFocus() ?: return false
    return field.canScrollVertically(if (rise < 0) 1 else -1)
  }

  // ExpoView is a LinearLayout, which would measure and place the children itself
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) =
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit
}
