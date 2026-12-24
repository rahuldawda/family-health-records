// STORY-057 AC-6 / STORY-025 AC-5 (web, S5-B9 design round): the mixed values line has a plural for each half, and the Calm chips use Calm body size. Server render of the report screen and a scan of the stylesheet.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportScreen } from '../src/reports/ReportScreen.tsx';
import { byId, text } from './helpers/html.ts';

const base = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: null, doctor: null, personName: 'Asha', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 1, removedPages: 0, labels: [] as string[], handwritten: false };
const line = (values: { read: number; checked: number; waiting: number }) => text(byId(renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReportScreen report={{ ...base, values }} onBack={() => {}} onOpen={() => {}} onRetry={() => {}} /></I18nextProvider>), 'report-values-line')).replace(/\s+/g, ' ');

describe('STORY-057 AC-6 the mixed values line pluralises each half', () => {
  it('STORY-057 AC-6 3 in Trends, 1 waiting: "3 values are in Trends. 1 value is waiting to be checked."', () => { expect(line({ read: 4, checked: 3, waiting: 1 })).toBe('3 values are in Trends. 1 value is waiting to be checked.'); });
  it('STORY-057 AC-6 1 in Trends, 3 waiting: "1 value is in Trends. 3 values are waiting to be checked."', () => { expect(line({ read: 4, checked: 1, waiting: 3 })).toBe('1 value is in Trends. 3 values are waiting to be checked.'); });
  it('STORY-057 AC-6 2 and 2: both plural', () => { expect(line({ read: 4, checked: 2, waiting: 2 })).toBe('2 values are in Trends. 2 values are waiting to be checked.'); });
});

describe('STORY-025 AC-5 Calm chips are Calm body size', () => {
  const css = readFileSync(join(import.meta.dirname, '../src/reports/reports.css'), 'utf8');
  it('STORY-025 AC-5 a Calm rule sets the status chips to the Calm body size and 48 px', () => {
    const rule = /html\[data-ui-mode='calm'\] \.report-chip[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('--type-calm-body-size');
    expect(rule).toContain('min-height: 48px');
  });
  it('STORY-025 AC-5 the table is not held to the narrow page width', () => { expect(css).toMatch(/\.page\.reports\s*\{\s*max-width: 56rem/); });
});
