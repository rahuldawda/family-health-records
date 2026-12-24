// STORY-091 AC7, STORY-073 AC3 (web): the policy version may wrap after its hyphen, in "Your privacy" and in the policy.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ConsentSettings } from '../src/ConsentSettings.tsx';
import { PolicyPage } from '../src/PublicPages.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const drawn = CONSENT_VERSIONS.privacy_notice.replace('-', '-\u200b');

describe('STORY-091 AC7 the drawn policy version on the web', () => {
  it('STORY-091 AC7 "Your privacy" may wrap the version after its hyphen', () => {
    expect(render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion={CONSENT_VERSIONS.privacy_notice} onDeleteAccount={() => {}} />)).toContain(drawn);
  });
  it('STORY-091 AC7 the policy page may wrap the version after its hyphen', () => {
    expect(render(<PolicyPage />)).toContain(drawn);
  });
});
