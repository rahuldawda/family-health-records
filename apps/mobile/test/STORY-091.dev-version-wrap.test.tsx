// STORY-091 AC7, STORY-073 AC3 (mobile): the policy version may wrap after its hyphen, in "Your privacy" and in the policy.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { PolicyScreen } = await import('../src/PolicyScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const drawn = CONSENT_VERSIONS.privacy_notice.replace('-', '-\u200b');
const noop = () => {};

describe('STORY-091 AC7 the drawn policy version on Android', () => {
  it('STORY-091 AC7 "Your privacy" may wrap the version after its hyphen', () => {
    expect(render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion={CONSENT_VERSIONS.privacy_notice} onOpenPolicy={noop} onDeleteAccount={noop} />)).toContain(drawn);
  });
  it('STORY-091 AC7 the policy screen may wrap the version after its hyphen', () => {
    expect(render(<PolicyScreen onBack={noop} onDeleteAccount={noop} />)).toContain(drawn);
  });
});
