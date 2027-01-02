// STORY-108 AC14, design contract S5-A12 rule 8 and section 5 (Android, qa-lead): the report screen's values line says "in Trends" only of values the chart draws. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';
import { CASES, drawn, reportData } from '../../../packages/core/test/helpers/report-line-rows.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');

// Calm has the whole line; Standard leaves out what the page shows by itself (STORY-132.fewer-words.test.tsx)
describe('STORY-108 AC14 the report screen and the chart agree (Android, Calm)', () => {
  it.each(CASES)('STORY-108 AC14 %s', async (_name, rows, date, want) => {
    const report = await reportData(rows, date);
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><LookSizes calm><ReportScreen report={report} onBack={() => {}} onRetry={() => {}} /></LookSizes></I18nextProvider>);
    const line = text(byId(html, 'report-values-line')).replace(/\s+/g, ' ').trim().replace(/&quot;/g, '"');
    expect(line).toBe(want);
    const said = /(\d+) values? (?:is|are) in Trends\./.exec(line);
    expect(said ? Number(said[1]) : 0).toBe(drawn(rows));
  });
});
