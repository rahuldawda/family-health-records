// STORY-091 AC7, STORY-073 AC3 (web): a version may wrap after its hyphen, with a <wbr> so that copied text stays clean: in "Your privacy", in the policy and in "About and disclaimer".
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { AboutScreen } from '../src/disclaimer/AboutScreen.tsx';
import { ConsentSettings } from '../src/ConsentSettings.tsx';
import { PolicyPage } from '../src/PublicPages.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const drawn = CONSENT_VERSIONS.privacy_notice.replace(/-(?=\d)/, '-<wbr/>');

describe('STORY-091 AC7 the drawn policy version on the web', () => {
  it('STORY-091 AC7 "Your privacy" may wrap the version after its hyphen', () => {
    expect(render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion="privacy-8bec595e" onDeleteAccount={() => {}} />)).toContain('privacy-8bec595e'.replace('-', "-<wbr/>"));
  });
  it('STORY-091 AC7 the policy page may wrap the version after its hyphen', () => {
    expect(render(<PolicyPage />)).toContain(drawn);
  });
  it('STORY-091 AC7 "About and disclaimer" uses the same rule for its version', () => {
    expect(render(<AboutScreen agreedOn={null} version="1.4.0-27" appName="x" licences="" onBack={() => {}} />)).toContain('1.4.0-<wbr/>27');
  });
  it('STORY-091 AC7 no zero-width space is in any of them, so a copied version is the stored one', () => {
    for (const html of [render(<PolicyPage />), render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion={CONSENT_VERSIONS.privacy_notice} onDeleteAccount={() => {}} />)]) expect(html).not.toContain('\u200b');
  });
});
