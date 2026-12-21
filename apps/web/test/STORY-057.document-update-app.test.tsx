// STORY-057 AC5 (web, non-protected): the notice for a report this build cannot read: plain words, no alert, a Reload page button and Back; the key core returns exists in the catalogue.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { readDocument } from '@fhr/core';
import { DocumentUpdateApp } from '../src/upload/DocumentUpdateApp.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');

describe('STORY-057 AC5 a report of a newer version', () => {
  it('STORY-057 AC5 the web says to reload, with a Reload page button and Back, and is not an alert', () => {
    const html = render(<DocumentUpdateApp onBack={() => {}} />);
    expect(html).toContain('Reload this page to get the newest version, then open the report again.');
    expect(html).toMatch(/data-testid="document-update-app"/); expect(html).not.toMatch(/role="alert"/);
    expect(html).toMatch(/data-testid="document-reload"[^>]*>Reload page</); expect(html).toMatch(/data-testid="document-back"[^>]*>Back</);
  });
  it('STORY-057 AC5 the key core returns has the Android text in the catalogue, and the reader gives that key for a version it does not know', () => {
    const r = readDocument({ id: 'x', encryption_version: 1 });
    expect(r).toEqual({ ok: false, code: 'update_app', messageKey: 'document.updateApp' });
    expect(i18n.t('document.updateApp')).toBe('This report was saved with a newer version of the app. Update the app, then open the report again.');
  });
});

describe('STORY-006 the upload cap value', () => {
  it('STORY-006 R3 the cap is the engine limit unless a sound number below it is given (the default reads the variable only when the E2E switch is on)', async () => {
    const { uploadCap } = await import('../src/upload/ports.ts');
    expect(uploadCap(undefined)).toBe(64 * 1024 * 1024); expect(uploadCap('5000000')).toBe(5_000_000); expect(uploadCap('abc')).toBe(64 * 1024 * 1024); expect(uploadCap('999999999999')).toBe(64 * 1024 * 1024);
  });
});
