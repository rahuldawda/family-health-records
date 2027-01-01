// STORY-015 AC3 and AC7 (S5-B10): the values of a report on DF-3, the page view (DF-4) and the way in. Rendered with react-dom/server; synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import type { ListedValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ReportPage, type ReportPageProps } from '../src/reports/ReportPage.tsx';
import { ReportScreen } from '../src/reports/ReportScreen.tsx';
import { ReportValues, type ReportValuesProps } from '../src/reports/ReportValues.tsx';
import { reportPageOf, routeOf } from '../src/router.ts';
import { byId, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const value = (o: Partial<ListedValue> = {}): ListedValue => ({ id: 'v1', name: 'LDL cholesterol', value: '142', unit: 'mg/dL', range: { kind: 'between', low: 50, high: 100, unit: 'mg/dL' }, state: 'high', unverified: false, waiting: false, pageNo: 2, box: { x: 0.1, y: 0.4, w: 0.5, h: 0.05 }, ...o });
const list = (o: Partial<ReportValuesProps> = {}) => render(<ReportValues status="ready" values={[value()]} date="14 Jun 2026" inTrash={false} online calm={false} onSee={noop} onRetry={noop} {...o} />);
const page = (o: Partial<ReportPageProps> = {}) => render(<ReportPage pageNo={2} pageCount={3} report={{ typeWord: 'Lab report', isLab: true, date: '14 Jun 2026', person: 'Asha' }} row={{ name: 'LDL cholesterol', pageNo: 2, box: { x: 0.1, y: 0.4, w: 0.5, h: 0.05 } }} state={{ k: 'ready', src: 'data:image/png;base64,AAAA' }} zoom={0} look="standard" onBack={noop} onZoom={noop} onPage={noop} onRetry={noop} {...o} />);

describe('STORY-015 AC3 the values on a report', () => {
  it('STORY-015 AC3 a row says the test, value, status and report range, and its button names the test and date', () => {
    const html = list();
    expect(text(byId(html, 'report-value-name-v1'))).toBe('LDL cholesterol');
    expect(text(byId(html, 'report-value-value-v1'))).toBe('142 mg/dL');
    expect(text(byId(html, 'report-value-status-v1'))).toContain('High');
    expect(text(byId(html, 'report-value-range-v1'))).toContain('50 to 100 mg/dL');
    const see = byId(html, 'report-value-see-v1')!;
    expect(see.attrs['aria-label']).toBe('See on report: LDL cholesterol, 14 Jun 2026');
    expect(text(see)).toBe('See on report');
  });
  it('STORY-015 AC3 a waiting value says "To check" and no status', () => {
    const html = list({ values: [value({ state: null, waiting: true })] });
    expect(byId(html, 'report-value-status-v1')).toBeNull();
    expect(text(byId(html, 'report-value-tocheck-v1'))).toBe('To check');
  });
  it('STORY-084 AC2 a report in Trash: "Source deleted" and no "See on report"', () => {
    const html = list({ inTrash: true });
    expect(byId(html, 'report-value-see-v1')).toBeNull();
    expect(text(byId(html, 'report-value-deleted-v1'))).toContain('Source deleted');
  });
  it('STORY-015 AC3 offline: the button says so and is off', () => {
    const see = byId(list({ online: false }), 'report-value-see-v1')!;
    expect(see.attrs['aria-disabled']).toBe('true');
    expect(text(see)).toBe('Needs a connection');
  });
  it('STORY-015 AC3 loading, failed with "Try again", and nothing for a report with no values', () => {
    expect(byId(list({ status: 'loading', values: [] }), 'report-values-loading')).not.toBeNull();
    expect(byId(list({ status: 'error', values: [] }), 'report-values-retry')).not.toBeNull();
    expect(list({ values: [] })).toBe('');
  });
});

describe('STORY-015 AC3 the page view', () => {
  it('STORY-015 AC3 says the page, the report and the row, and frames it', () => {
    const html = page();
    expect(text(byId(html, 'report-page-title'))).toBe('Page 2 of 3');
    expect(text(byId(html, 'report-page-report'))).toBe('Lab report, 14 Jun 2026. For Asha');
    expect(text(byId(html, 'report-page-row'))).toBe('LDL cholesterol');
    expect(byId(html, 'page-highlight')).not.toBeNull();
    expect(html).toContain('alt="Page 2 of 3 of a lab report from 14 Jun 2026; the highlighted row is LDL cholesterol"');
    expect(byId(html, 'report-page-region')!.attrs['tabindex']).toBe('0');
    expect(html.indexOf('disclaimer-footer')).toBeGreaterThan(html.indexOf('report-page-region'));
  });
  it('STORY-015 AC3 another page of the report has no frame and no row words; a value with no box says the row is not marked', () => {
    const other = page({ pageNo: 1 });
    expect(byId(other, 'page-highlight')).toBeNull();
    expect(byId(other, 'report-page-row')).toBeNull();
    const nobox = page({ row: { name: 'LDL cholesterol', pageNo: 2, box: null } });
    expect(text(byId(nobox, 'report-page-nobox'))).toBe('The row is not marked on this page.');
    expect(byId(nobox, 'page-highlight')).toBeNull();
  });
  it('STORY-015 AC3 sizes and pages: each end is off but stays; a one-page report has no page buttons', () => {
    const first = page({ pageNo: 1 });
    expect(byId(first, 'report-page-prev')!.attrs['aria-disabled']).toBe('true');
    expect(byId(first, 'report-page-smaller')!.attrs['aria-disabled']).toBe('true');
    const last = page({ pageNo: 3, zoom: 3 });
    expect(byId(last, 'report-page-next')!.attrs['aria-disabled']).toBe('true');
    expect(byId(last, 'report-page-bigger')!.attrs['aria-disabled']).toBe('true');
    expect(text(byId(last, 'report-page-size'))).toBe('Size: 300%');
    expect(byId(page({ pageNo: 1, pageCount: 1 }), 'report-page-next')).toBeNull();
  });
  it.each([
    ['loading', 'report-page-loading', 'Loading the page...', false],
    ['error', 'report-page-error', 'We could not open this page. Try again.', true],
    ['offline', 'report-page-offline', 'Needs a connection', true],
    ['limit', 'report-page-limit', 'You have opened many files in the last hour. Try again later.', false],
    ['gone', 'report-page-gone', 'This report is not available any more.', false],
  ] as const)('STORY-015 AC3 state %s', (k, id, words, retry) => {
    const html = page({ state: { k } as ReportPageProps['state'] });
    expect(text(byId(html, id))).toBe(words);
    expect(byId(html, 'report-page-region')).toBeNull();
    expect(byId(html, 'report-page-retry') !== null).toBe(retry);
    expect(pageText(html)).toContain('Back');
  });
  it('STORY-057 AC-5 a file of a version this build cannot read: "update the app" and no page, no page buttons', () => {
    const html = page({ state: { k: 'update' } });
    expect(byId(html, 'document-update-app')).not.toBeNull();
    expect(byId(html, 'document-back')).not.toBeNull();
    for (const id of ['report-page-region', 'report-page-bigger', 'report-page-retry', 'report-page-row']) expect(byId(html, id)).toBeNull();
  });
});

describe('STORY-015 AC3 the address of a page holds ids and a page number only', () => {
  it('STORY-015 AC3 /reports/<id>/page/<n> is the page view', () => {
    expect(routeOf('/reports/abc-1/page/2')).toBe('reportPage');
    expect(reportPageOf('/reports/abc-1/page/2')).toEqual({ documentId: 'abc-1', pageNo: 2 });
    expect(reportPageOf('/reports/abc-1/page/0')).toBeNull();
    expect(routeOf('/reports/abc-1')).toBe('report');
  });
});

describe('STORY-015 AC3 the pages of a report have their own entries', () => {
  const report = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: null, doctor: null, personName: 'Asha', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 3, removedPages: 1, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };
  const screen = (o: Partial<React.ComponentProps<typeof ReportScreen>> = {}) => render(<ReportScreen report={report} onBack={noop} onOpen={noop} onRetry={noop} onPage={noop} {...o} />);
  it('STORY-015 AC3 a heading, the count, one link a page and the removed pages under them', () => {
    const html = screen();
    expect(text(byId(html, 'report-pages-title'))).toBe('Pages');
    expect(text(byId(html, 'report-page-link-3'))).toBe('Page 3 of 3');
    expect(byId(html, 'report-page-link-3')!.attrs.href).toBe('/reports/d1/page/3');
    expect(html.indexOf('report-page-link-3')).toBeLessThan(html.indexOf('report-removed-pages'));
  });
  it('STORY-015 AC3 offline the entries are off and say why', () => {
    const html = screen({ online: false });
    expect(byId(html, 'report-page-link-1')!.attrs['aria-disabled']).toBe('true');
    expect(text(byId(html, 'report-pages-offline'))).toBe('Needs a connection');
  });
  it('STORY-015 AC3 a report in Trash has no entries', () => {
    const html = screen({ report: { ...report, inTrash: { daysLeft: 3 } } });
    expect(html).not.toContain('report-page-link-');
    expect(html).not.toContain('data-testid="report-pages"'); // the count stood beside nothing else and is gone (STORY-122)
  });
});
