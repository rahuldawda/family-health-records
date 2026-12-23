import { KeyboardInsetView } from '../modules/fhr-keyboard-inset/index.ts';
import { AppRoot } from '../src/AppRoot.tsx';
import { attachKeyboardMeasure, KeyboardSafe } from '../src/keyboard-safe.tsx';

export default function Index() {
  attachKeyboardMeasure(KeyboardInsetView);
  return (
    <KeyboardSafe>
      <AppRoot />
    </KeyboardSafe>
  );
}
