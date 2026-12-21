// STORY-057 AC5 (Android, non-protected): the notice for a report this build cannot read: the update words and Back only (no download link is invented).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { DocumentUpdateApp } = await import('../src/DocumentUpdateApp.tsx');
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);

describe('STORY-057 AC5 a report of a newer version (Android)', () => {
  it('STORY-057 AC5 it says to update the app and offers Back only', () => {
    const html = render(<DocumentUpdateApp onBack={() => {}} />);
    expect(text(byId(html, 'document-update-app'))).toContain('Update the app, then open the report again.');
    expect(text(byId(html, 'document-back'))).toBe('Back'); expect(html).not.toMatch(/Download|Reload/);
  });
});
