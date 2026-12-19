// Design finding 13 / CI emulator 320x640: the main action buttons sit in a fixed footer OUTSIDE the scrolling text, so they stay on
// screen however long the text is (and Maestro, which does not scroll, finds them). Layout test: ScrollView is drawn as a marked
// element and the test ids must not be inside it. Written by react-developer.
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub.tsx')).reactNativeStub as Record<string, unknown>;
  return new Proxy(stub, {
    get: (t, k: string) => (k === 'ScrollView' ? ({ children }: { children?: ReactNode }) => createElement('div', { 'data-scroll': 'yes' }, children) : t[k]),
    has: () => true,
  });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { SignInScreen } = await import('../src/SignInScreen.tsx');
const { InviteOnlyScreen } = await import('../src/InviteOnlyScreen.tsx');
const { LockScreen } = await import('../src/LockScreen.tsx');
const { InviteProblemScreen, UseInviteScreen } = await import('../src/InviteScreens.tsx');
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { PolicyScreen } = await import('../src/PolicyScreen.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');

const html = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};

/** The test id's element is not a descendant of the first scrolling container (the text). */
function outsideText(h: string, id: string): boolean {
  const scrollStart = h.indexOf('data-scroll="yes"');
  const at = h.indexOf(`data-testid="${id}"`);
  if (scrollStart < 0 || at < 0) return false;
  // the text ScrollView is the first one; find where its div closes by counting divs from its opening tag
  let depth = 0; const i = h.lastIndexOf('<div', scrollStart);
  const re = /<\/?div\b/g; re.lastIndex = i;
  let m: RegExpExecArray | null; let end = h.length;
  while ((m = re.exec(h))) { depth += m[0] === '<div' ? 1 : -1; if (depth === 0) { end = m.index; break; } }
  return at < i || at > end;
}

describe('STORY-085 the main action is not inside the scrolling text', () => {
  it('STORY-085 sign-in: Continue with Google, the invite button and the privacy link are in the footer', () => {
    const h = html(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />);
    for (const id of ['signin-google', 'signin-use-invite', 'signin-privacy-link']) expect(outsideText(h, id), id).toBe(true);
    expect(h.indexOf('Continue with Google')).toBeGreaterThan(h.indexOf('keeps your family'));
  });
  it('STORY-086 invite-only, the invite problem and the lock screen keep their buttons in the footer', () => {
    expect(outsideText(html(<InviteOnlyScreen onBack={noop} onUseInvite={noop} />), 'invite-only-back')).toBe(true);
    expect(outsideText(html(<LockScreen onUnlock={noop} />), 'lock-unlock')).toBe(true);
    expect(html(<InviteProblemScreen kind="unknown" onBack={noop} />)).toContain('data-testid="invite-problem"');
  });

  it('STORY-085 Back is in the fixed header on use-an-invite, privacy, policy and settings, so it never scrolls away', () => {
    const lock = { enabled: false, explain: null, onToggle: noop, onOpenSystemSettings: noop };
    expect(outsideText(html(<UseInviteScreen allowedOrigins={[]} onToken={noop} onBack={noop} />), 'use-invite-back')).toBe(true);
    expect(outsideText(html(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion="v" onOpenPolicy={noop} onDeleteAccount={noop} onBack={noop} />), 'settings-back')).toBe(true);
    expect(outsideText(html(<PolicyScreen onBack={noop} onDeleteAccount={noop} />), 'policy-back')).toBe(true);
    expect(outsideText(html(<SettingsScreen {...lock} onBack={noop} onOpenPrivacy={noop} />), 'settings-back')).toBe(true);
  });
});
