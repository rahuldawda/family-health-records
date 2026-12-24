// STORY-108 AC14, design contract S5-A12 rule 8 and section 5 (web, qa-lead): the report screen's values line says "in Trends" only of values the chart draws. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportScreen } from '../src/reports/ReportScreen.tsx';
import { byId, text } from './helpers/html.ts';
import { CASES, drawn, reportData } from '../../../packages/core/test/helpers/report-line-rows.ts';

describe('STORY-108 AC14 the report screen and the chart agree (web)', () => {
  it.each(CASES)('STORY-108 AC14 %s', async (_name, rows, date, want) => {
    const report = await reportData(rows, date);
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReportScreen report={report} onBack={() => {}} onOpen={() => {}} onRetry={() => {}} /></I18nextProvider>);
    const line = text(byId(html, 'report-values-line')).replace(/\s+/g, ' ').trim().replace(/&quot;/g, '"');
    expect(line).toBe(want);
    const said = /(\d+) values? (?:is|are) in Trends\./.exec(line);
    expect(said ? Number(said[1]) : 0).toBe(drawn(rows));
  });
});
