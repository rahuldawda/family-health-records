// STORY-085 AC1 (mobile) and STORY-086 AC1 (the invite-only screen's words). Server render with a react-native test double
// (test/helpers/rn-stub.tsx). Contract: apps/mobile/src/SignInScreen.tsx and InviteOnlyScreen.tsx (docs/design/mobile/sign-in-and-invites.md SI-1, SI-4).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const { SignInScreen } = await import('../src/SignInScreen.tsx');
const { InviteOnlyScreen } = await import('../src/InviteOnlyScreen.tsx');

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};

describe('STORY-085 mobile sign-in screen', () => {
  it('STORY-085 AC1 shows exactly one "Continue with Google" button (test id signin-google)', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />);
    expect(html.match(/data-testid="signin-google"/g)).toHaveLength(1);
    expect(html).toMatch(/<button[^>]*data-testid="signin-google"[^>]*>(<[^>]+>)*[^<]*Continue with Google/);
  });

  it('STORY-085 AC1 offers no other sign-in method: no password or email field, no Apple, Facebook, passkey, phone or email-code wording', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />);
    expect(html).not.toMatch(/type="(password|email)"/);
    expect(html).not.toMatch(/\b(Apple|Facebook|passkey|password|one-time code|phone number)\b/i);
    expect(html).not.toMatch(/Sign in with email|Email me/i);
  });

  it('STORY-085 SI-1 has a header, the invite-link entry and the privacy link, all from the catalogue', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />);
    expect(html).toContain('role="heading"');
    expect(html).toContain('I have an invite link or QR code');
    expect(html).toContain('Read how your data is used');
    expect(html).toMatch(/<button[^>]*data-testid="signin-privacy-link"/); // opens the in-app policy with no session
  });

  it('STORY-085 edge: with no network the screen says "You need internet to sign in" and keeps the Google button', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} status="offline" />);
    expect(html).toContain('You need internet to sign in');
    expect(html).toContain('data-testid="signin-google"');
  });

  it('STORY-085 AC3 a cancelled prompt shows no error text: idle and cancelled look the same', () => {
    const idle = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />);
    const cancelled = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} status="cancelled" />);
    expect(cancelled).toBe(idle);
  });

  it('STORY-093 pseudo-locale: in en-XA the button text is accented, so nothing is hard-coded', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />, 'en-XA');
    expect(html).not.toContain('Continue with Google');
    expect(html).toMatch(/[\u00C0-\u024F]/);
  });
});

describe('STORY-086 mobile invite-only screen', () => {
  it('STORY-086 AC1 says the app is invite-only, tells the user to ask the family for an invite link, and that nothing was saved', () => {
    const html = render(<InviteOnlyScreen onBack={noop} onUseInvite={noop} />);
    expect(html).toContain('This app is invite-only');
    expect(html).toContain('Ask your family for an invite link');
    expect(html).toContain('We did not save anything about you.');
    expect(html).toContain('data-testid="invite-only-title"');
  });

  it('STORY-086 SI-4 offers no request-an-invite or sign-up path', () => {
    const html = render(<InviteOnlyScreen onBack={noop} onUseInvite={noop} />);
    expect(html).not.toMatch(/request (an )?invite|sign up|create (an )?account|register/i);
  });
});
