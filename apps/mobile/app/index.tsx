import { KeyboardInsetView } from '../modules/fhr-keyboard-inset/index.ts';
import { AppRoot } from '../src/AppRoot.tsx';
import { attachKeyboardMeasure, KeyboardSafe } from '../src/keyboard-safe.tsx';
import { useUpdateCheck } from '../src/update/useUpdateCheck.ts';

export default function Index() {
  attachKeyboardMeasure(KeyboardInsetView);
  useUpdateCheck(); // STORY-089: on app start and on every return to the front
  return (
    <KeyboardSafe>
      <AppRoot />
    </KeyboardSafe>
  );
}
