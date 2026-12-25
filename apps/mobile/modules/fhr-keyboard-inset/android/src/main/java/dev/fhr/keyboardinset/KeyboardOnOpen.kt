package dev.fhr.keyboardinset

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.inputmethod.InputMethodManager
import android.widget.EditText

/**
 * STORY-014 (design section 162). Focuses the text field inside [wrapper] and asks for its keyboard, once per opening, when ALL hold: the wrapper is attached, its window (a sheet's React Native Modal has its own) has
 * the focus, and the field is attached, has a size and is enabled. JavaScript cannot know that moment: with Fabric its onLayout can come before the native view is mounted, and InputMethodManager.showSoftInput drops a
 * request for a view the input method does not serve yet. Driven by callbacks only (attach, window focus, the draw pass that follows a layout); no timer, no retry. UI thread only.
 */
internal class KeyboardOnOpen(private val wrapper: ViewGroup) {
  private var open = false
  private var asked = false
  private var watching = false
  private var before: View? = null // what had the focus when this opening began
  private val onDraw = ViewTreeObserver.OnPreDrawListener {
    tryAsk()
    true
  }

  fun setOpen(value: Boolean) {
    if (value == open) return
    open = value
    if (value) {
      start()
    } else {
      asked = false
      stop()
    }
  }

  fun attached() = start()

  fun detached() = stop()

  private fun start() {
    if (!open || asked || watching || !wrapper.isAttachedToWindow) return
    watching = true
    before = wrapper.rootView.findFocus()
    wrapper.viewTreeObserver.addOnPreDrawListener(onDraw)
    wrapper.invalidate()
  }

  private fun stop() {
    if (!watching) return
    watching = false
    before = null
    wrapper.viewTreeObserver.removeOnPreDrawListener(onDraw)
  }

  fun tryAsk() {
    if (!watching || !wrapper.hasWindowFocus()) return
    val field = editTextIn(wrapper) ?: return
    if (!field.isAttachedToWindow || field.width <= 0 || field.height <= 0 || !field.isEnabled) return
    val now = wrapper.rootView.findFocus()
    // the person has gone to another text field since this opening began: the focus stays there, and nothing more is asked
    val movedOn = now != null && now !== field && now !== before && now.onCheckIsTextEditor()
    asked = true
    stop()
    if (movedOn || !field.requestFocus()) return // requestFocus shows no keyboard; React Native hears of the focus through the field's own focus event
    // Posted: Android tells the input method about a newly focused window and view only after its focus listeners (ViewRootImpl), and this may run from one.
    field.post { show(field) }
  }

  private fun show(field: EditText) {
    // gone, or the person has moved on: nothing is asked and the focus is not taken back
    if (!field.isAttachedToWindow || !field.hasWindowFocus() || !field.isFocused) return
    // the conditions React Native's own field sets before it asks
    if (!field.isEnabled || !field.isInTouchMode || !field.showSoftInputOnFocus) return
    (field.context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(field, 0)
  }

  private fun editTextIn(group: ViewGroup): EditText? {
    for (i in 0 until group.childCount) {
      val child = group.getChildAt(i)
      if (child is EditText) return child
      if (child is ViewGroup) editTextIn(child)?.let { return it }
    }
    return null
  }
}
