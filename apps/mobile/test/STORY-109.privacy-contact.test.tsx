// STORY-109 (Android): AC2 (Your privacy shows the contact next to how to complain), AC4 (the button opens the mail app with the address only; the address is also selectable text),
// AC6 (never half a contact), AC7 (nothing cut to one line; the control says what it does and is at least 48 dp).
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Props = Record<string, unknown>;
const opened = vi.hoisted(() => ({ urls: [] as string[], fail: false, drawn: [] as Record<string, unknown>[] }));
vi.mock('react-i18next', async () => {
  const i18n = (await import('@fhr/i18n')).createI18n({ locale: 'en-IN' }).instance;
  return { useTranslation: () => ({ t: i18n.t.bind(i18n) }) };
});
// The host elements keep a note of the props they were drawn with, so a press and the text settings can be checked.
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub.tsx')).reactNativeStub as Record<string, (p: Props) => React.ReactNode>;
  const noted = (name: string) => (p: Props) => { opened.drawn.push(p); return stub[name]!(p); };
  return { useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }), StyleSheet: stub.StyleSheet, ScrollView: stub.ScrollView, View: noted('View'), Text: noted('Text'), Pressable: noted('Pressable'), Linking: { openURL: async (u: string) => { opened.urls.push(u); if (opened.fail) throw new Error('no mail app'); } } };
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { PrivacyContact } = await import('../src/PrivacyContact.tsx');
const { PolicyScreen } = await import('../src/PolicyScreen.tsx');

const NAME = 'Example Contact';
const EMAIL = 'privacy@family.example';
const render = (el: React.ReactElement) => renderToString(el);
const set = (name?: string, email?: string) => { vi.stubEnv('EXPO_PUBLIC_PRIVACY_CONTACT_NAME', name); vi.stubEnv('EXPO_PUBLIC_PRIVACY_CONTACT_EMAIL', email); };
const settings = (role?: 'owner' | 'caregiver' | 'member' | 'viewer') => render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion="privacy-v1" onOpenPolicy={() => {}} onDeleteAccount={() => {}} role={role} />);
beforeEach(() => { set(NAME, EMAIL); opened.urls = []; opened.fail = false; opened.drawn = []; });
/** The props of the element with this testID, as last drawn. */
const drawn = (id: string): Props => opened.drawn.filter((p) => p.testID === id).at(-1)!;
afterEach(() => vi.unstubAllEnvs());

describe('STORY-109 AC-2 Your privacy (Android)', () => {
  it('STORY-109 AC-2 shows the name and email right after how to complain, for every role', () => {
    for (const role of ['owner', 'caregiver', 'member', 'viewer', undefined] as const) {
      const html = settings(role);
      const at = ['How to complain', 'data-testid="privacy-contact-name"', 'data-testid="privacy-contact-email"', 'Correct anything wrong'].map((x) => html.indexOf(x));
      expect(at.every((x) => x >= 0), String(role)).toBe(true);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(html).toContain(NAME); expect(html).toContain(EMAIL);
    }
  });
  it('STORY-109 AC-2 the policy inside the app shows it under "Who runs this app", which says "the person named here"', () => {
    const html = render(<PolicyScreen onBack={() => {}} onDeleteAccount={() => {}} />);
    const at = ['Who runs this app', 'data-testid="privacy-contact-email"'].map((x) => html.indexOf(x));
    expect(at[0]).toBeGreaterThanOrEqual(0); expect(at[1]).toBeGreaterThan(at[0]!);
  });
});

describe('STORY-109 AC-4 using it (Android)', () => {
  const press = () => { const html = render(<PrivacyContact />); (drawn('privacy-contact-write').onPress as () => void)(); return html; };
  it('STORY-109 AC-4 the button opens the mail app with the address and nothing else; name and address are selectable text', () => {
    const html = press();
    expect(opened.urls).toEqual([`mailto:${EMAIL}`]);
    for (const id of ['privacy-contact-name', 'privacy-contact-email']) expect(drawn(id).selectable, id).toBe(true);
    expect(drawn('privacy-contact-email').children).toBe(EMAIL);
    expect(html).toContain(EMAIL);
  });
  it('STORY-109 AC-4 no mail app: nothing breaks and the address stays on screen', async () => {
    opened.fail = true;
    const html = press();
    await new Promise((r) => setTimeout(r, 0));
    expect(opened.urls).toHaveLength(1);
    expect(html).toContain(EMAIL);
  });
});

describe('STORY-109 AC-6 not set (Android)', () => {
  for (const [label, name, email] of [['both missing', undefined, undefined], ['both empty', '', ''], ['no name', '  ', EMAIL], ['no email', NAME, '']] as const) {
    it(`STORY-109 AC-6 ${label}: says it is not set in this build; no half contact, no "undefined", no button`, () => {
      set(name, email);
      const html = settings();
      expect(html).toContain('The contact details are missing in this version of the app.');
      expect(html).not.toContain('undefined'); expect(html).not.toContain('privacy-contact-write');
      expect(html).not.toContain(NAME); expect(html).not.toContain(EMAIL);
    });
  }
});

describe('STORY-109 AC-7 large text and TalkBack (Android)', () => {
  it('STORY-109 AC-7 nothing is held to one line, the button is named for what it does with the person as its hint, and is at least 48 dp', () => {
    render(<PrivacyContact />);
    for (const id of ['privacy-contact-name', 'privacy-contact-email']) { expect(drawn(id).numberOfLines, id).toBeUndefined(); expect(drawn(id).allowFontScaling, id).not.toBe(false); }
    const b = drawn('privacy-contact-write');
    expect(b.accessibilityLabel).toBe('Send an email');
    expect(b.accessibilityHint).toBe(NAME);
    expect((Object.assign({}, ...[b.style].flat(2)) as { minHeight: number }).minHeight).toBeGreaterThanOrEqual(48);
  });
});
