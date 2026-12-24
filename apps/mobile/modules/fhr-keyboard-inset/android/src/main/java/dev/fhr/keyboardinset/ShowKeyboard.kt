package dev.fhr.keyboardinset

import android.content.Context
import android.view.View
import android.view.ViewTreeObserver
import android.view.inputmethod.InputMethodManager
import android.widget.TextView

/**
 * STORY-014 (design section 162). Focuses [field] and asks for its keyboard once, when the field's OWN window (a sheet's React Native Modal has its own) has the focus. Only native code can tell that moment:
 * InputMethodManager.showSoftInput drops a request for a view the input method does not serve yet, which no view is before its window has the focus. No timer and no retry; call it on the UI thread.
 */
internal fun showKeyboardWhenReady(field: View) {
  if (field.isAttachedToWindow) {
    focusAndAsk(field)
    return
  }
  field.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
    override fun onViewAttachedToWindow(v: View) {
      v.removeOnAttachStateChangeListener(this)
      focusAndAsk(v)
    }

    override fun onViewDetachedFromWindow(v: View) = Unit
  })
}

private fun focusAndAsk(field: View) {
  field.requestFocus() // shows no keyboard by itself; React Native hears of the focus through the field's own focus event
  if (field.hasWindowFocus()) {
    askAfterThisTurn(field)
    return
  }
  val waiting = object : ViewTreeObserver.OnWindowFocusChangeListener, View.OnAttachStateChangeListener {
    override fun onWindowFocusChanged(hasFocus: Boolean) {
      if (!hasFocus) return
      stop()
      askAfterThisTurn(field)
    }

    override fun onViewAttachedToWindow(v: View) = Unit

    override fun onViewDetachedFromWindow(v: View) = stop()

    private fun stop() {
      field.viewTreeObserver.removeOnWindowFocusChangeListener(this)
      field.removeOnAttachStateChangeListener(this)
    }
  }
  field.viewTreeObserver.addOnWindowFocusChangeListener(waiting)
  field.addOnAttachStateChangeListener(waiting)
}

private fun askAfterThisTurn(field: View) {
  // Android calls the window-focus listeners BEFORE it tells the input method about the window and its focused view (ViewRootImpl.handleWindowFocusChanged); what is posted here runs after both.
  field.post {
    // the sheet may be gone, or the person may have moved on: then nothing is asked, and the focus is not taken back
    if (!field.isAttachedToWindow || !field.hasWindowFocus() || !field.isFocused) return@post
    // the same conditions React Native's own field sets before it asks
    if (!field.isEnabled || !field.isInTouchMode || (field as? TextView)?.showSoftInputOnFocus == false) return@post
    (field.context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(field, 0)
  }
}
