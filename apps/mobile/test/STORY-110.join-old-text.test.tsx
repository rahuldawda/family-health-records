// STORY-110 design contract 2b and 2c (Android). The download address needs STORY-089, so no main button is drawn and the help line says whom to ask.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { by } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { JoinOutdatedScreen } = await import('../src/JoinOutdatedScreen.tsx');

describe('STORY-110 2b joining refused (Android)', () => {
  it('STORY-110 2b 2c says the invite was not used, whom to ask, and only "Back"', () => {
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><JoinOutdatedScreen onBack={() => {}} /></I18nextProvider>);
    for (const words of ['This app needs an update', 'You have not joined yet. Your invite was not used.', 'We changed our privacy policy. This version of the app does not have the new text. Install the new version, then tap your invite link again.', 'The link is in the message your family sent you.', 'Ask the person who invited you for the new version.']) expect(html).toContain(words);
    expect(by(html, 'update-needed-back')).toBeDefined();
    expect(by(html, 'update-needed-get')).toBeUndefined();
    expect(html).not.toContain('Try again');
  });
  const root = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
  it('STORY-110 2b the refusal opens it, and system Back leads to sign-in', () => {
    expect(root).toMatch(/r\.status === 'outdated'\) setScreen\('joining'\)/);
    expect(root).toMatch(/'problem', 'joining'\]\.includes\(screen\)\) \{ leaveInvite\(\); return true; \}/);
  });
});
