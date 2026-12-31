// STORY-011 (docs/design/contracts/UPLOAD-LEAVE.md, part A): the note itself. Its place beside the bar and the button is measured in a browser (e2e/web/STORY-011-not-saved.spec.ts).
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';
import { describe, expect, it } from 'vitest';
import { NotSavedNote } from '../src/upload/NotSavedNote.tsx';

describe('STORY-011 the note after leaving "Check before saving"', () => {
  it('STORY-011 the note is a polite status with the agreed words and no button', () => {
    const html = renderToStaticMarkup(<I18nextProvider i18n={createI18n({ locale: 'en' }).instance}><NotSavedNote onDismiss={() => {}} /></I18nextProvider>);
    expect(html).toMatch(/role="status"[^>]*data-testid="upload-not-saved"/); expect(html).toContain('>The report was not saved.<'); expect(html).not.toContain('<button');
  });
});
