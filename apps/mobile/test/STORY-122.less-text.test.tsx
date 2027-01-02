// STORY-122 AC14 to AC16 on Android ("less text"): what a form still needs is asked for after the press, above the pinned button; a sign stands for known words and TalkBack hears the words. Made-up people and values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const words = vi.hoisted(() => ({ t: null as unknown as (k: string, o?: unknown) => string }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: words.t, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', KeyboardAvoidingView: 'View', TouchableWithoutFeedback: 'View',
  StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s, absoluteFill: {}, hairlineWidth: 1 }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }),
  AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null, Platform: { OS: 'android' }, BackHandler: { addEventListener: () => ({ remove: () => {} }) },
}));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaInsetsContext: { _currentValue: { top: 0, bottom: 0, left: 0, right: 0 } }, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-native-svg', () => ({ default: 'Svg', Svg: 'Svg', Path: 'Path', Rect: 'Rect', G: 'G', Circle: 'Circle', Defs: 'Defs', LinearGradient: 'LinearGradient', RadialGradient: 'RadialGradient', Stop: 'Stop', ClipPath: 'ClipPath' }));
vi.mock('../modules/fhr-keyboard-inset/index.ts', () => ({ KeyboardInsetView: 'keyboard-measure', FocusOnOpenView: 'View', ScrollOverFieldView: 'View' }));

const { AboutYouScreen } = await import('../src/AboutYouScreen.tsx');
const { AddPersonScreen } = await import('../src/AddPersonScreen.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { LookChoiceScreen } = await import('../src/LookChoiceScreen.tsx');
const { SignButton } = await import('../src/signs.tsx');
const { TransferOwnershipScreen } = await import('../src/TransferOwnershipScreen.tsx');
const { UploadPersonScreen } = await import('../src/upload/UploadPersonScreen.tsx');
words.t = createI18n({ locale: 'en-IN' }).instance.t as never;

const noop = () => {};
beforeEach(() => resetRender());
/** One screen that is pressed and typed in: what is drawn, and the words that ask for something. */
function screen(el: React.ReactElement, reasonId: string) {
  const at = async (id: string): Promise<Node> => byTestId(await renderSettled(el), id)!;
  return {
    at,
    press: async (id: string) => { ((await at(id)).props['onPress'] as () => void)(); await renderSettled(el); },
    type: async (id: string, value: string) => { ((await at(id)).props['onChangeText'] as (v: string) => void)(value); await renderSettled(el); },
    reason: async () => { const n = byTestId(await renderSettled(el), reasonId); return n ? textOf([n]).trim() : null; },
  };
}

describe('STORY-122 AC14 a form asks for what is missing after the press, one thing at a time (Android)', () => {
  it('STORY-122 AC14 STORY-064 "Add a person": name, then the date, then the relationship; nothing is saved before all three', async () => {
    const saved: unknown[] = [];
    const s = screen(<AddPersonScreen today="2026-12-19" onContinue={(v) => saved.push(v)} onBack={noop} />, 'add-reason');
    expect(await s.reason(), 'nothing is asked before a press').toBeNull();
    await s.press('add-continue'); expect(await s.reason()).toBe('Add a name first');
    expect((await s.at('add-reason')).props['accessibilityLiveRegion'], 'TalkBack hears it').toBe('polite');
    await s.type('add-name', 'Gita'); expect(await s.reason(), 'the words go when the field is filled, and the next is not asked for yet').toBeNull();
    await s.press('add-continue'); expect(await s.reason()).toBe('Add a date of birth');
    await s.type('add-dob', '8 8 1948'); await s.press('add-continue');
    expect(await s.reason(), 'above the button the words name what to choose').toBe('Relationship to you: Choose');
    expect(saved).toEqual([]);
    await s.press('add-relationship-parent'); await s.press('add-continue');
    expect(saved).toEqual([{ full_name: 'Gita', date_of_birth: '1948-08-08', relationship: 'parent' }]);
  });
  it('STORY-122 AC14 STORY-100 "About you": the date, or the name when it was cleared', async () => {
    const saved = vi.fn();
    const s = screen(<AboutYouScreen {...({ initialName: 'Asha', today: '2026-12-19', online: true, onContinue: saved, onOk: saved } as unknown as Parameters<typeof AboutYouScreen>[0])} />, 'about-reason');
    await s.press('about-continue'); expect(await s.reason()).toBe('Add your date of birth');
    await s.type('about-name', ''); await s.press('about-continue'); expect(await s.reason()).toBe('Name is needed');
    expect(saved).not.toHaveBeenCalled();
  });
  it('STORY-122 AC14 STORY-072, STORY-062 and STORY-001: a press with nothing chosen asks for a choice and does not go on', async () => {
    const go = vi.fn();
    for (const [el, button, reasonId, asks] of [
      [<LookChoiceScreen key="1" variant="setup" selected={null} onSelect={noop} onSubmit={go} />, 'look-submit', 'look-reason', 'Choose one to continue'],
      [<TransferOwnershipScreen key="2" {...({ candidates: [{ id: 'c', name: 'Carol', role: 'caregiver' }], onSelect: noop, onTransfer: go, onConfirm: go, onCancel: noop } as unknown as Parameters<typeof TransferOwnershipScreen>[0])} />, 'transfer-cta', 'transfer-reason', 'Choose a person first'],
      [<UploadPersonScreen key="3" people={[{ id: 'a', name: 'Asha' }, { id: 'b', name: 'Bina' }]} onlyId={null} chosen={null} look="standard" onChoose={noop} onContinue={go} onCancel={noop} />, 'upload-continue', 'upload-person-reason', words.t('upload.chooseFirst')],
    ] as const) {
      resetRender(); const s = screen(el, reasonId);
      expect(await s.reason(), reasonId).toBeNull(); await s.press(button); expect(await s.reason(), reasonId).toBe(asks);
    }
    expect(go).not.toHaveBeenCalled();
  });
});

describe('STORY-122 AC15 a sign stands for known words, and TalkBack hears the words (Android)', () => {
  it('STORY-122 AC15 the picture buttons: a sign, spoken in words; in Calm the words stand on the button', async () => {
    const button = (scale: 'standard' | 'calm') => screen(<ScaleProvider scale={scale}><SignButton sign="bigger" name="Bigger" testID="b" onPress={noop} /></ScaleProvider>, 'b');
    expect(await button('standard').reason()).toBe('+'); expect((await button('standard').at('b')).props['accessibilityLabel']).toBe('Bigger');
    resetRender(); expect(await button('calm').reason()).toBe('Bigger');
  });
});

describe('STORY-122 AC16 the emergency contact has one heading, and a missing part leaves no gap (Android)', () => {
  const card = async (contact: Record<string, unknown>) => { resetRender(); return renderSettled(<EmergencyCardView {...({ name: 'Asha', age: 41, look: 'standard', entry: 'list', card: { bloodGroup: 'O+', allergies: ['Dust'], conditions: ['None'], medicines: ['None'], contact: { name: '', relationship: '', phone: '', told: true, ...contact } }, updatedAt: '2026-12-19T08:30:00.000Z', status: 'online', canEdit: false, canDial: true, onCall: noop, onEdit: noop, onRetry: noop, onCopyRetry: noop, onBack: noop } as unknown as Parameters<typeof EmergencyCardView>[0])} />); };
  const seen = async (contact: Record<string, unknown>) => textOf(await card(contact)).replace(/\s+/g, ' ').replace(/^.*Emergency contact /, '');
  it('STORY-122 AC16 "Ravi, Son" and the number, each spoken with its label', async () => {
    expect(await seen({ name: 'Ravi', relationship: 'Son', phone: '+91 98765 43210' })).toMatch(/^Ravi , Son \+91 98765 43210/);
    const t = await card({ name: 'Ravi', relationship: 'Son', phone: '+91 98765 43210' });
    expect(['name', 'relationship', 'phone'].map((k) => byTestId(t, `ec-contact-${k}`)!.props['accessibilityLabel'])).toEqual(['Name: Ravi', 'Relationship: Son', 'Phone: +91 98765 43210']);
  });
  it('STORY-122 AC16 a part that is missing says what is missing, with its label', async () => {
    expect(await seen({ name: 'Ravi', phone: '+91 98765 43210' })).toMatch(/^Ravi Relationship Not recorded \+91/);
    expect(await seen({ relationship: 'Son', phone: '+91 98765 43210' })).toMatch(/^Son Name Not recorded \+91/);
    expect(await seen({ name: 'Ravi', relationship: 'Son' })).toMatch(/^Ravi , Son Phone Not recorded/);
  });
});
