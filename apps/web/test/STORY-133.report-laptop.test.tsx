// STORY-133 (web): one report on a laptop in the new look. Drawn to text; the paper itself is checked in the browser. Made-up values.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import type { ListedValue, ReportScreenData } from '@fhr/core';
import { LaptopValues, type LaptopValuesProps } from '../src/reports/LaptopValues.tsx';
import { ReportScreen, type ReportScreenProps } from '../src/reports/ReportScreen.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const noop = () => {};
const value = (id: string, o: Partial<ListedValue> = {}): ListedValue => ({ id, code: 'HGB', name: 'Hemoglobin', value: '11.6', unit: 'g/dL', range: { kind: 'between', low: 12, high: 15, unit: 'g/dL' }, limits: { low: 12, high: 15, refText: '12 - 15' }, state: 'low', unverified: false, waiting: false, pageNo: 1, box: { x: 0.1, y: 0.2, w: 0.8, h: 0.02 }, ...o });
const values = [
  value('a'), value('b', { code: 'PLT', name: 'Platelet count', value: '245000', unit: '/uL', range: { kind: 'between', low: 150000, high: 410000, unit: '/uL' }, limits: { low: 150000, high: 410000, refText: null }, state: 'in_range', unverified: true }),
  value('c', { code: 'CHOL_TOTAL', name: 'Total cholesterol', value: '212', unit: 'mg/dL', range: { kind: 'text', text: '< 200' }, limits: { low: null, high: 200, refText: '< 200' }, state: 'high', pageNo: 2 }),
  value('d', { code: 'NEUT_PCT', name: 'Neutrophils (percent of leukocytes)', value: '58', unit: '%', state: null, waiting: true }),
];
const list = (o: Partial<LaptopValuesProps> = {}) => draw(<LaptopValues documentId="d" token={async () => null} status="ready" values={values} date="12 Dec 2026" inTrash={false} online pages={3} line={<p>nothing was read</p>} onRetry={noop} onCorrect={noop} onPage={noop} {...o} />);
const row = (html: string, id: string) => text(new RegExp(`data-testid="report-value-${id}"[\\s\\S]*?</div>`).exec(html)![0].replace(/^[^>]*>/, ''));

describe('STORY-133 one report on a laptop (web)', () => {
  it('STORY-133 AC14 each row says name, number, unit, range and state; a waiting one "To check", with no bar and no High or Low', () => {
    const html = list();
    expect([row(html, 'a'), row(html, 'b'), row(html, 'c'), row(html, 'd')]).toEqual(['Hemoglobin 11.6 g/dL 12 to 15 Low', 'Platelet count Unverified 2,45,000 /uL 1,50,000 to 4,10,000 In range', 'Total cholesterol 212 mg/dL under 200 High', 'Neutrophils % 58 % 12 to 15 To check']);
    expect(html).not.toContain('report-value-rangeline-d"');
    expect(text(html)).toMatch(/Values in this report Blood count Hemoglobin .* Cholesterol Total cholesterol/);
  });
  it('STORY-133 AC14 the first value is chosen, "Correct" is for it, and a screen reader hears full names', () => {
    const html = list();
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toContain('data-testid="report-value-change-a"'); expect(html).not.toContain('report-value-change-b');
    expect(html).toContain('aria-label="Neutrophils % 58 % 12 to 15 To check, Neutrophils (percent of leukocytes), report range 12 to 15"');
    expect(list({ onCorrect: undefined })).not.toContain('report-value-change');
  });
  it('STORY-133 AC15 the paper: which page of how many, and words where it cannot be shown', () => {
    const html = list();
    expect(text(html)).toContain('1 of 3'); expect(html).toMatch(/data-testid="report-paper-prev"[^>]*aria-disabled="true"/);
    expect(text(list({ online: false }))).toContain('Needs a connection');
    expect(list({ inTrash: true })).not.toContain('report-paper');
    expect(text(list({ values: [] }))).toContain('nothing was read');
  });
  const report: ReportScreenData = { id: 'd', type: 'lab_report', documentDate: '2026-12-12', lab: 'Sample Path Labs', doctor: 'Dr. N. Example', personName: 'Lakshmi Synthetic', adder: { kind: 'you' as const }, addedOn: '2026-12-12', pages: 3, removedPages: 0, labels: [], handwritten: false, values: { read: 24, checked: 22, waiting: 2 }, mayChange: true } as ReportScreenData;
  const screen = (o: Partial<ReportScreenProps> = {}) => draw(<ReportScreen laptop report={report} onBack={noop} onOpen={noop} onRetry={noop} onCheck={noop} {...o} />);
  it('STORY-133 AC14 one top line: back, the type, whose and when, where; then what waits, the file, and the rest under three dots', () => {
    const html = screen(); const top = text(html.slice(0, html.indexOf('data-testid="report-more"')));
    expect(top).toMatch(/^Lab report Lakshmi Synthetic, 12 Dec 2026 Sample Path Labs, Dr\. N\. Example 2 values to check Download/);
    expect(text(html)).toContain('Added by you for Lakshmi Synthetic on 12 Dec 2026');
    expect(html).toMatch(/class="look-pop look-more__box" hidden=""/);
  });
  it('STORY-133 AC14 a report that could not be read, is gone or is in Trash says so', () => {
    for (const [status, id] of [['error', 'report-error'], ['gone', 'report-gone'], ['offline', 'report-offline'], ['loading', 'report-loading']] as const) expect(screen({ status })).toContain(`data-testid="${id}"`);
    const trash = screen({ report: { ...report, inTrash: { daysLeft: 12 } } as ReportScreenData });
    expect(trash).toContain('report-in-trash'); expect(trash).not.toContain('"report-open"'); expect(trash).not.toContain('report-check');
  });
});
