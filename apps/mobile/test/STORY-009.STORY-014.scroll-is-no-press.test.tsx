// A swipe that starts on a button must not press it. What Android hands the button here is what Pressability hands it when no MOVE
// arrives: press-in where the finger went down, press where it came up.
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

type Touch = { nativeEvent: { pageY?: number } };
type Props = { testID?: string; onPressIn?: (e?: Touch) => void; onPress?: (e?: Touch) => void };
const drawn = new Map<string, Props>();

vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub;
  const record = (p: Props & { children?: ReactNode }) => { if (p.testID) drawn.set(p.testID, p); return <div>{typeof p.children === 'function' ? null : p.children}</div>; };
  return { ...stub, View: stub.View, Text: stub.Text, Pressable: record, TouchableWithoutFeedback: record };
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { Button, CheckRow, NavRow } = await import('../src/kit.tsx');
const { RepeatWarning } = await import('../src/upload/RepeatWarning.tsx');
const { ChoiceRow } = await import('../src/review/fields.tsx');

const draw = (node: ReactNode): void => { drawn.clear(); renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>); };
const at = (pageY: number): Touch => ({ nativeEvent: { pageY } });
/** A finger down on the control at `down`, up at `up`. */
const finger = (id: string, down: number, up: number) => { const p = drawn.get(id)!; p.onPressIn?.(at(down)); p.onPress?.(at(up)); };
/** TalkBack, a keyboard or a switch: a press with no touch. */
const noTouch = (id: string) => drawn.get(id)!.onPress?.({ nativeEvent: {} });

const warning = (saveAnyway: () => void) => (
  <RepeatWarning view={{ id: 'same', key: 'same', name: 'Asha', date: null, forOther: false } as never} failed={false} checking={false} who="Asha" saving={false} pressed="report" blocked={false} onSkip={() => {}} onSaveAnyway={saveAnyway} />
);

describe('STORY-009 a swipe over "Save anyway" saves nothing', () => {
  it('STORY-009 AC3: a swipe down or up that starts on the button does nothing', () => {
    const save = vi.fn();
    draw(warning(save));
    finger('upload-repeat-save', 230, 486);
    finger('upload-repeat-save', 230, 181);
    expect(save).not.toHaveBeenCalled();
  });

  it('STORY-009 AC3: a finger that shakes up to 48 still presses', () => {
    const save = vi.fn();
    draw(warning(save));
    finger('upload-repeat-save', 230, 230);
    finger('upload-repeat-save', 230, 278);
    finger('upload-repeat-save', 230, 182);
    expect(save).toHaveBeenCalledTimes(3);
  });

  it('STORY-009 AC3: TalkBack, keyboard and switch presses count, also after a swipe the list took', () => {
    const save = vi.fn();
    draw(warning(save));
    noTouch('upload-repeat-save');
    drawn.get('upload-repeat-save')!.onPressIn?.(at(600)); // the scroll took this touch: no press follows it
    noTouch('upload-repeat-save');
    drawn.get('upload-repeat-save')!.onPress?.();
    expect(save).toHaveBeenCalledTimes(3);
  });
});

describe('STORY-014 a swipe answers nothing', () => {
  const cases: [string, (on: () => void) => ReactNode][] = [
    ['Yes, it matches (the shared Button)', (on) => <Button kind="primary" testID="x" label="Yes" onPress={on} />],
    ['a tick row', (on) => <CheckRow testID="x" label="Told" checked={false} onPress={on} />],
    ['a review choice', (on) => <ChoiceRow testID="x" label="High" selected={false} onPress={on} />],
    ['a row that opens something', (on) => <NavRow testID="x" label="Open" onPress={on} />],
  ];
  for (const [name, el] of cases) {
    it(`STORY-014 AC-1 ${name}`, () => {
      const on = vi.fn();
      draw(el(on));
      finger('x', 300, 400);
      expect(on).not.toHaveBeenCalled();
      finger('x', 300, 310);
      expect(on).toHaveBeenCalledTimes(1);
    });
  }
});
