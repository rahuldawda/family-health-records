import { KeyboardInsetView, showKeyboard } from '../modules/fhr-keyboard-inset/index.ts';
import { findNodeHandle } from 'react-native';
import { AppRoot } from '../src/AppRoot.tsx';
import { attachKeyboardAsk, type AskKeyboard } from '../src/focus-on-open.ts';
import { attachKeyboardMeasure, KeyboardSafe } from '../src/keyboard-safe.tsx';
import { useUpdateCheck } from '../src/update/useUpdateCheck.ts';

// a field that opens ready to type: the native side focuses it and asks for the keyboard when the field's own window has the focus
const askKeyboard: AskKeyboard = (field) => {
  const tag = findNodeHandle(field as unknown as Parameters<typeof findNodeHandle>[0]);
  if (tag == null) field.focus();
  else void showKeyboard(tag).catch(() => field.focus());
};

export default function Index() {
  attachKeyboardMeasure(KeyboardInsetView);
  attachKeyboardAsk(askKeyboard);
  useUpdateCheck(); // STORY-089: on app start and on every return to the front
  return (
    <KeyboardSafe>
      <AppRoot />
    </KeyboardSafe>
  );
}
