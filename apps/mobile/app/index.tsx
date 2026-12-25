import { FocusOnOpenView, KeyboardInsetView } from '../modules/fhr-keyboard-inset/index.ts';
import { AppRoot } from '../src/AppRoot.tsx';
import { attachFocusOnOpen, type OpenKeyboardView } from '../src/focus-on-open.ts';
import { attachKeyboardMeasure, KeyboardSafe } from '../src/keyboard-safe.tsx';
import { useUpdateCheck } from '../src/update/useUpdateCheck.ts';

// around a field that opens ready to type; named here only when drawn, like the rest of the native module in tests
const OpenKeyboard: OpenKeyboardView = (props) => <FocusOnOpenView {...props} />;

export default function Index() {
  attachKeyboardMeasure(KeyboardInsetView);
  attachFocusOnOpen(OpenKeyboard);
  useUpdateCheck(); // STORY-089: on app start and on every return to the front
  return (
    <KeyboardSafe>
      <AppRoot />
    </KeyboardSafe>
  );
}
