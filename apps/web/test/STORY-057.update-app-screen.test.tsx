// STORY-057 AC5 (web): the report screen shows "update the app" in place of a stored report of a version this build does not know. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportScreen } from '../src/reports/ReportScreen.tsx';

const report = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: 'Synthetic Lab', doctor: null, personName: 'Asha Synthetic', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 1, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };
const draw = (updateApp: boolean) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <ReportScreen report={{ ...report, ...(updateApp ? { updateApp: true as const } : {}) }} onBack={() => {}} onOpen={() => {}} onRetry={() => {}} />
  </I18nextProvider>,
);

describe('STORY-057 AC5 the report screen on the web', () => {
  it('STORY-057 AC5 an unknown version shows the title, the message, "Reload page" and "Back", and nothing of the file', () => {
    const html = draw(true);
    for (const id of ['report-title', 'document-update-app', 'document-reload', 'document-back']) expect(html, id).toContain(`data-testid="${id}"`);
    for (const id of ['report-open', 'report-person', 'report-lab', 'report-values-line', 'report-back']) expect(html, id).not.toContain(`data-testid="${id}"`);
    expect(html).not.toContain('Synthetic Lab');
  });
  it('STORY-057 AC5 a known version shows the report as before', () => {
    const html = draw(false);
    expect(html).toContain('data-testid="report-open"');
    expect(html).not.toContain('document-update-app');
  });
});
