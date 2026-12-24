// A swipe is not a press. When the screen is busy, Android can hand JS the finger's DOWN and UP with no MOVE between them: nothing
// scrolls, nothing cancels the touch, and Pressability presses on release wherever the finger is by then (seen in CI, "Save anyway").
import type { GestureResponderEvent } from 'react-native';

/** How far the finger may move up or down on the screen and still have pressed (unsteady hands). */
export const PRESS_DRIFT = 48;

// one finger holds the responder at a time, so one value serves every button, rows made in a loop too
let downAt: number | null = null;
const yOf = (e?: GestureResponderEvent): number | null => (typeof e?.nativeEvent?.pageY === 'number' ? e.nativeEvent.pageY : null);

/** Where the finger went down: `onPressIn`. */
export const notePress = (e?: GestureResponderEvent): void => { downAt = yOf(e); };

/** Asked first thing in `onPress`: true when the finger came up so far from where it went down that this was a swipe. */
export function swiped(e?: GestureResponderEvent): boolean {
  const from = downAt;
  const to = yOf(e);
  downAt = null;
  return from !== null && to !== null && Math.abs(to - from) > PRESS_DRIFT;
}

/** Spread on a Pressable in place of `onPress`. TalkBack, a keyboard and a switch send no touch position: they always press. */
export function stillPress(onPress: ((e?: GestureResponderEvent) => void) | undefined) {
  return { onPressIn: notePress, onPress: onPress && ((e?: GestureResponderEvent) => { if (!swiped(e)) onPress(e); }) };
}
