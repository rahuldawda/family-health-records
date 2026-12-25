// STORY-091 AC7, STORY-073 AC3 (mobile): a version may wrap after its hyphen, in "Your privacy", in the policy and in "About and disclaimer".
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { AboutScreen } = await import('../src/disclaimer/AboutScreen.tsx');
const { PolicyScreen } = await import('../src/PolicyScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const drawn = CONSENT_VERSIONS.privacy_notice.replace(/-(?=\d)/, '-\u200b');
const noop = () => {};

describe('STORY-091 AC7 the drawn policy version on Android', () => {
  it('STORY-091 AC7 "Your privacy" may wrap the version after its hyphen', () => {
    expect(render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion="privacy-8bec595e" onOpenPolicy={noop} onDeleteAccount={noop} />)).toContain('privacy-8bec595e'.replace('-', "-\u200b"));
  });
  it('STORY-091 AC7 the policy screen may wrap the version after its hyphen', () => {
    expect(render(<PolicyScreen onBack={noop} onDeleteAccount={noop} />)).toContain(drawn);
  });
  it('STORY-091 AC7 "About and disclaimer" uses the same rule for its version', () => {
    expect(render(<AboutScreen agreedOn={null} version="1.4.0-27" appName="x" licences="" onBack={noop} />)).toContain('1.4.0-\u200b27');
  });
});
