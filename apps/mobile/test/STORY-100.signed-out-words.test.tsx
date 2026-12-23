// STORY-100: an ended session on the sign-in screen says what to do next, directly under the title (design-manager, 23 Dec 2026).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { by, pageText } = await import('./helpers/recording-rn.tsx');
const { SignInScreen } = await import('../src/SignInScreen.tsx');
const draw = (status?: 'signed_out') => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SignInScreen status={status} onContinueWithGoogle={() => {}} onUseInvite={() => {}} onOpenPrivacy={() => {}} /></I18nextProvider>).replace(/<!-- -->/g, '');

describe('STORY-100 the sign-in screen after the session ended', () => {
  it('STORY-100 says so and what to do, above the first paragraph, not as an error', () => {
    const html = draw('signed_out');
    const line = by(html, 'signin-signed-out')!;
    expect(line.text).toBe('You have been signed out. Please sign in again.');
    expect(line.props.accessibilityRole).toBeUndefined();
    const text = pageText(html);
    expect(text.indexOf('You have been signed out.')).toBeLessThan(text.indexOf(createI18n({ locale: 'en-IN' }).instance.t('signin.welcome.body1')));
  });
  it('STORY-100 says nothing otherwise', () => { expect(by(draw(), 'signin-signed-out')).toBeUndefined(); });
});
