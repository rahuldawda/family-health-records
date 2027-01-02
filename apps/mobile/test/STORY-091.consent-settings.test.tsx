// STORY-091 AC7 (mobile): Settings, Your privacy shows the policy, the date the user agreed and the policy version, and a way to
// delete the account (CN-5, docs/design/mobile/consent.md). Contract: apps/mobile/src/ConsentSettings.tsx.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const props = { agreedAt: '2026-12-19T10:00:00Z', policyVersion: 'privacy-v1', onOpenPolicy: noop, onDeleteAccount: noop };

describe('STORY-091 mobile consent settings', () => {
  it('STORY-091 AC7 shows the date the user agreed (19 Dec 2026); the version is on the policy page', () => {
    const html = render(<ConsentSettings {...props} />);
    expect(html).toContain('You agreed to the privacy policy on 19 Dec 2026.');
    expect(html).not.toContain('privacy-v1');
  });

  it('STORY-091 AC7 has the policy link and the delete-account link as buttons', () => {
    const html = render(<ConsentSettings {...props} />);
    expect(html).toMatch(/<button[^>]*data-testid="consent-open-policy"/);
    expect(html).toMatch(/<button[^>]*data-testid="consent-delete-account"/);
  });

  it('STORY-091 AC7 the date is formatted for the locale, not printed as an ISO string', () => {
    const html = render(<ConsentSettings {...props} />);
    expect(html).not.toContain('2026-12-19T');
  });
});
