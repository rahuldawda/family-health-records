// STORY-085 AC1 (web) and STORY-086 AC1 (the invite-only screen's words). Server render, like STORY-093.home-screen.
// Contract: apps/web/src/SignInScreen.tsx and InviteOnlyScreen.tsx (docs/design/web/sign-in-and-invites.md SI-1, SI-4).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { SignInScreen } from '../src/SignInScreen.tsx';
import { InviteOnlyScreen } from '../src/InviteOnlyScreen.tsx';

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};

describe('STORY-085 web sign-in screen', () => {
  it('STORY-085 AC1 shows exactly one "Continue with Google" button (test id signin-google)', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} />);
    expect(html.match(/data-testid="signin-google"/g)).toHaveLength(1);
    expect(html).toMatch(/<button[^>]*data-testid="signin-google"[^>]*>[^<]*Continue with Google/);
  });

  it('STORY-085 AC1 offers no other sign-in method: no password or email field, no Apple, Facebook, passkey, phone or email-code wording', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} />);
    expect(html).not.toMatch(/type="(password|email)"/);
    expect(html).not.toMatch(/\b(Apple|Facebook|passkey|password|one-time code|phone number)\b/i);
    expect(html).not.toMatch(/Sign in with email|Email me/i);
  });

  it('STORY-085 SI-1 is a landmark page: one main, one h1, the privacy link goes to /privacy, and the "Have an invite?" field has a visible label', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} />);
    expect(html.match(/<main/g)).toHaveLength(1);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<a[^>]*href="\/privacy"/);
    expect(html).toMatch(/<label[^>]*>[^<]*Paste your invite link/);
  });

  it('STORY-085 edge: offline shows "You need internet to sign in" and keeps the Google button', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} status="offline" />);
    expect(html).toContain('You need internet to sign in');
    expect(html).toContain('data-testid="signin-google"');
  });

  it('STORY-085 AC3 a cancelled prompt shows no error text and no alert region content: cancelled and idle look the same', () => {
    const idle = render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} />);
    expect(render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} status="cancelled" />)).toBe(idle);
  });

  it('STORY-093 pseudo-locale: in en-XA the button text is accented, so nothing is hard-coded', () => {
    const html = render(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} />, 'en-XA');
    expect(html).not.toContain('Continue with Google');
    expect(html).toMatch(/[\u00C0-\u024F]/);
  });
});

describe('STORY-086 web invite-only screen', () => {
  it('STORY-086 AC1 says the app is invite-only, tells the user to ask the family for an invite link, and that nothing was saved', () => {
    const html = render(<InviteOnlyScreen onBack={noop} onUseInviteLink={noop} />);
    expect(html).toContain('This app is invite-only');
    expect(html).toContain('Ask your family for an invite link');
    expect(html).toContain('We did not make an account for you.');
    expect(html).toContain('data-testid="invite-only-title"');
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it('STORY-086 SI-4 offers no request-an-invite or sign-up path', () => {
    const html = render(<InviteOnlyScreen onBack={noop} onUseInviteLink={noop} />);
    expect(html).not.toMatch(/request (an )?invite|sign up|create (an )?account|register/i);
  });
});
