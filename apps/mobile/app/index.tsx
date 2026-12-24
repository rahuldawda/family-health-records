import { KeyboardInsetView } from '../modules/fhr-keyboard-inset/index.ts';
import { AppState } from 'react-native';
import { AppRoot } from '../src/AppRoot.tsx';
import { attachWindowBlur, type WindowBlur } from '../src/focus-on-open.ts';
import { attachKeyboardMeasure, KeyboardSafe } from '../src/keyboard-safe.tsx';
import { useUpdateCheck } from '../src/update/useUpdateCheck.ts';

// a sheet's window has taken the focus from the app's: only then may a field that opens with its sheet ask for the keyboard
const windowBlur: WindowBlur = (lost) => { const sub = AppState.addEventListener('blur', lost); return () => sub.remove(); };

export default function Index() {
  attachKeyboardMeasure(KeyboardInsetView);
  attachWindowBlur(windowBlur);
  useUpdateCheck(); // STORY-089: on app start and on every return to the front
  return (
    <KeyboardSafe>
      <AppRoot />
    </KeyboardSafe>
  );
}
