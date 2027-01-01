import { FocusOnOpenView, KeyboardInsetView, ScrollOverFieldView } from '../modules/fhr-keyboard-inset/index.ts';
import { AppRoot } from '../src/AppRoot.tsx';
import { BelowStatusBar } from '../src/BelowStatusBar.tsx';
import { attachFocusOnOpen, type OpenKeyboardView } from '../src/focus-on-open.ts';
import { attachKeyboardMeasure, KeyboardSafe } from '../src/keyboard-safe.tsx';
import { attachScrollOverField, type ScrollOverFieldNative } from '../src/scroll-over-field.ts';
import { TextScaleProvider } from '../src/text-scale.tsx';
import { useUpdateCheck } from '../src/update/useUpdateCheck.ts';

// around a field that opens ready to type; named here only when drawn, like the rest of the native module in tests
const OpenKeyboard: OpenKeyboardView = (props) => <FocusOnOpenView {...props} />;

const ScrollOver: ScrollOverFieldNative = (props) => <ScrollOverFieldView {...props} />;

export default function Index() {
  attachKeyboardMeasure(KeyboardInsetView);
  attachFocusOnOpen(OpenKeyboard);
  attachScrollOverField(ScrollOver);
  useUpdateCheck(); // STORY-089: on app start and on every return to the front
  return (
    <KeyboardSafe>
      <TextScaleProvider><BelowStatusBar><AppRoot /></BelowStatusBar></TextScaleProvider>
    </KeyboardSafe>
  );
}
