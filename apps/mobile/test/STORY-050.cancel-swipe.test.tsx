// STORY-050: "Cancel" on "Edit emergency card" drops what was typed, so a swipe that starts on it must not press it (still-press.ts). Made-up values only.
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
  return { ...stub, View: stub.View, Text: stub.Text, TextInput: stub.TextInput, Pressable: record };
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

const at = (pageY: number): Touch => ({ nativeEvent: { pageY } });

describe('STORY-050 "Cancel" on the edit form', () => {
  it('STORY-050 a swipe that starts on it keeps what was typed; a press, and TalkBack, cancel', () => {
    const cancel = vi.fn();
    renderToString(
      <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
        <EditEmergencyCard card={null} canEdit editing online status="idle" onAdd={() => {}} onEdit={() => {}} onChange={() => {}} onSave={() => {}} onCancel={cancel} />
      </I18nextProvider>,
    );
    const b = drawn.get('ec-cancel')!;
    b.onPressIn?.(at(500)); b.onPress?.(at(300));
    expect(cancel).not.toHaveBeenCalled();
    b.onPressIn?.(at(500)); b.onPress?.(at(520));
    b.onPress?.({ nativeEvent: {} });
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});
