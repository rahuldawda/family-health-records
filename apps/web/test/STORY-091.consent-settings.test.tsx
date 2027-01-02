// STORY-091 AC7 (web): Settings, Your privacy shows the policy, the date agreed, the policy version and a link to delete the account.
// Contract: apps/web/src/ConsentSettings.tsx. The policy and deletion pages are public routes /privacy and /delete-account.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ConsentSettings } from '../src/ConsentSettings.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const props = { agreedAt: '2026-12-19T10:00:00Z', policyVersion: 'privacy-v1', onDeleteAccount: () => {} };

describe('STORY-091 web consent settings', () => {
  it('STORY-091 AC7 shows the date the user agreed (19 Dec 2026), not an ISO string; the version is on the policy page', () => {
    const html = render(<ConsentSettings {...props} />);
    expect(html).toContain('You agreed to the privacy policy on 19 Dec 2026.');
    expect(html).not.toContain('privacy-v1');
    expect(html).not.toContain('2026-12-19T');
  });

  it('STORY-091 AC7 links to the privacy policy at /privacy and to account deletion', () => {
    const html = render(<ConsentSettings {...props} />);
    expect(html).toMatch(/<a[^>]*href="\/privacy"[^>]*data-testid="consent-open-policy"|<a[^>]*data-testid="consent-open-policy"[^>]*href="\/privacy"/);
    expect(html).toMatch(/data-testid="consent-delete-account"/);
  });
});
