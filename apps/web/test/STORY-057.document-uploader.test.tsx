// STORY-057 AC-6 (UI, web, S5-B9): the report screen (DF-3) shows "Added by <name> for <person> on <date>", the header, labels, pages and the values line, and (web only) Open file. Server render.
// Plan: docs/testing/s5/S5-B9.md (RC-6, RC-12, RC-13). Contract: docs/design/contracts/S5-B9.md section 2.
// Contract proposed by the qa-lead (tell the qa-lead before renaming): apps/web/src/reports/ReportScreen.tsx
//   <ReportScreen report={{ id, type: string, documentDate: string | null, lab: string | null, doctor: string | null, personName: string, adder: { kind: 'member'; name: string } | { kind: 'you' } | { kind: 'former' },
//                           addedOn: 'YYYY-MM-DD', pages: number | null, removedPages: number, labels: string[], handwritten: boolean, values: { read: number; checked: number; waiting: number }, photo?: boolean, inTrash?: { daysLeft: number } }}
//                 status?: 'idle' | 'loading' | 'error' | 'gone' | 'opening' | 'openStarted' | 'openError' | 'openLimit', online?: boolean, onBack, onOpen, onRetry />
// Ids: report-title, report-person, report-added-by, report-type, report-date, report-lab, report-doctor, report-chip-not-optimised, report-chip-handwritten, report-pages, report-removed-pages, report-values-line,
//      report-open, report-opening, report-open-copy, report-open-started, report-open-note, report-open-error, report-open-limit, report-open-offline, report-in-trash, report-back, report-loading, report-error, report-retry, report-gone, disclaimer-footer.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportScreen } from '../src/reports/ReportScreen.tsx';
import { all, byId, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
type Props = React.ComponentProps<typeof ReportScreen>;
const base = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', personName: 'Asha', adder: { kind: 'member' as const, name: 'Ravi' }, addedOn: '2026-06-15', pages: 3, removedPages: 0, labels: [] as string[], handwritten: false, values: { read: 4, checked: 4, waiting: 0 } };
const screen = (report: Partial<Props['report']> = {}, o: Partial<Props> = {}) => render(<ReportScreen report={{ ...base, ...report } as Props['report']} onBack={noop} onOpen={noop} onRetry={noop} {...o} />);
const at = (html: string, id: string) => text(byId(html, id)).replace(/\s+/g, ' ');

describe('STORY-057 AC-6 added by', () => {
  it('STORY-057 AC-6 "Added by Ravi on 15 Jun 2026": plain text, not a link', () => {
    const html = screen();
    expect(at(html, 'report-added-by')).toBe('Added by Ravi on 15 Jun 2026');
    expect(all(byId(html, 'report-added-by')!, (e) => e.tag === 'a' || e.tag === 'button')).toHaveLength(0);
  });
  it('STORY-057 AC-6 a deleted adder account: "Added by a former member on 15 Jun 2026"', () => { expect(at(screen({ adder: { kind: 'former' } }), 'report-added-by')).toBe('Added by a former member on 15 Jun 2026'); });
  it('STORY-057 AC-6 the reader added it: "Added by you on 15 Jun 2026" (contract question 11, recommendation)', () => { expect(at(screen({ adder: { kind: 'you' } }), 'report-added-by')).toBe('Added by you on 15 Jun 2026'); });
  it('STORY-057 AC-6 the day shown is the day added, not the date of report', () => { expect(at(screen({ documentDate: '2019-01-02', addedOn: '2026-06-15' }), 'report-added-by')).toContain('15 Jun 2026'); });
});

describe('STORY-057 AC-6 header, labels, pages', () => {
  it('STORY-057 AC-6 title "Lab report, 14 Jun 2026"; undated "Lab report, undated"; "Date of report: not found"', () => {
    expect(at(screen(), 'report-title')).toBe('Lab report, 14 Jun 2026');
    const undated = screen({ documentDate: null });
    expect(at(undated, 'report-title')).toBe('Lab report, undated');
    expect(at(undated, 'report-date')).toBe('Date of report: not found');
  });
  it('STORY-057 AC-6 lab and doctor only when known: the names alone on the screen, with their labels for a screen reader', () => {
    const seen = (id: string) => text(all(byId(screen(), id)!, (e) => e.attrs['aria-hidden'] === 'true')[0] ?? null); const spoken = (id: string) => text(all(byId(screen(), id)!, (e) => (e.attrs.class ?? '').includes('visually-hidden'))[0] ?? null);
    expect(seen('report-lab')).toBe('Example Diagnostics Lab'); expect(spoken('report-lab')).toBe('Lab or hospital: Example Diagnostics Lab');
    expect(seen('report-doctor')).toBe('Dr. Example Referrer'); expect(spoken('report-doctor')).toBe('Doctor: Dr. Example Referrer');
    expect(all(screen({ lab: null, doctor: null }), (e) => ['report-lab', 'report-doctor'].includes(e.attrs['data-testid'] ?? ''))).toHaveLength(0);
  });
  it('STORY-057 AC-6 the header texts are in the contract order', () => {
    const ids = all(screen({ labels: ['not_optimised'], handwritten: true, removedPages: 2 }), (e) => /^report-(title|person|added-by|type|date|lab|doctor|chip-not-optimised|chip-handwritten|pages|removed-pages|values-line)$/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']);
    expect(ids).toEqual(['report-title', 'report-lab', 'report-doctor', 'report-person', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-removed-pages', 'report-added-by', 'report-values-line']);
  });
  it('STORY-057 AC-6 no count of pages beside the list of pages, the removed-pages line only when above 0, the chips only when the labels say so', () => {
    expect(byId(screen(), 'report-pages')).toBeNull(); expect(pageText(screen())).not.toMatch(/\b3 pages\b/);
    expect(all(screen(), (e) => e.attrs['data-testid'] === 'report-removed-pages' || (e.attrs['data-testid'] ?? '').startsWith('report-chip-'))).toHaveLength(0);
    const html = screen({ removedPages: 2, labels: ['not_optimised'], handwritten: true });
    expect(at(html, 'report-removed-pages')).toBe('2 blank pages removed');
    expect(at(html, 'report-chip-not-optimised')).toContain('Not optimised');
    expect(at(html, 'report-chip-handwritten')).toContain('Handwritten');
  });
});

describe('STORY-057 AC-6 the values line (contract section 2, five cases)', () => {
  it('STORY-057 AC-6 read, none checked: "<n> values were read from this report. They are waiting to be checked."', () => { expect(at(screen({ values: { read: 5, checked: 0, waiting: 5 } }), 'report-values-line')).toContain('5 values were read from this report. They are waiting to be checked.'); });
  it('STORY-057 AC-6 some checked: "<c> values are in Trends. <w> values are waiting to be checked."', () => { expect(at(screen({ values: { read: 5, checked: 3, waiting: 2 } }), 'report-values-line')).toContain('3 values are in Trends. 2 values are waiting to be checked.'); });
  it('STORY-057 AC-6 all checked: "<n> values are in Trends."', () => { expect(at(screen({ values: { read: 4, checked: 4, waiting: 0 } }), 'report-values-line')).toContain('4 values are in Trends.'); });
  it('STORY-057 AC-6 none read in a PDF: "The app has no values from this report. If it has test results, check them on your own copy."', () => { expect(at(screen({ values: { read: 0, checked: 0, waiting: 0 } }), 'report-values-line')).toContain('The app has no values from this report. If it has test results, check them on your own copy.'); });
  it('STORY-057 AC-6 a photo or scan not read: "The app did not read values from this file. If it has test results, check them on your own copy."', () => { expect(at(screen({ photo: true, values: { read: 0, checked: 0, waiting: 0 } }), 'report-values-line')).toContain('The app did not read values from this file. If it has test results, check them on your own copy.'); });
  it('STORY-057 AC-6 a report with no date says its values cannot show in Trends, and never that they are on the charts', () => {
    for (const values of [{ read: 4, checked: 4, waiting: 0 }, { read: 5, checked: 3, waiting: 2 }, { read: 5, checked: 0, waiting: 5 }]) {
      const line = at(screen({ documentDate: null, values }), 'report-values-line');
      expect(line).toContain('This report has no date, so its values cannot show in Trends.');
      expect(line).not.toMatch(/on the charts|(is|are) in Trends/);
    }
  });
  it('STORY-057 AC-6 one value: no "1 values"', () => { expect(pageText(screen({ values: { read: 1, checked: 1, waiting: 0 } }))).not.toMatch(/\b1 values\b/); });
});

describe('STORY-057 AC-6 Download (web) and what is not on this screen yet', () => {
  it('STORY-057 AC-6 "Download": a button, no new tab; the copy line describes it and the Activity line follows', () => {
    const html = screen();
    const open = byId(html, 'report-open');
    expect(at(html, 'report-open')).toBe('Download');
    expect(open!.tag).toBe('button');
    expect(open!.attrs.target).toBeUndefined();
    expect(open!.attrs.href).toBeUndefined();
    expect(pageText(html)).not.toMatch(/new tab|Open file/i);
    expect(at(html, 'report-open-copy')).toBe('This saves a copy on this device. If others use it, delete the copy afterwards.');
    expect(open!.attrs['aria-describedby']).toContain('report-open-copy');
    expect(at(html, 'report-open-note')).toBe('Your family sees in Activity that you opened it.');
    expect(html.indexOf('data-testid="report-open"')).toBeLessThan(html.indexOf('data-testid="report-open-copy"'));
    expect(html.indexOf('data-testid="report-open-copy"')).toBeLessThan(html.indexOf('data-testid="report-open-note"'));
    expect(all(html, (e) => e.attrs['data-testid'] === 'report-open-started')).toHaveLength(0);
  });
  it('STORY-057 AC-6 while it works "Getting the file..."; once handed to the browser "Look in your browser\'s downloads.", between the button and the copy line', () => {
    expect(at(screen({}, { status: 'opening' }), 'report-opening')).toBe('Getting the file...');
    const html = screen({}, { status: 'openStarted' });
    const started = byId(html, 'report-open-started');
    expect(text(started)).toBe("Look in your browser's downloads.");
    expect(started!.attrs.role).toBe('status');
    expect(byId(html, 'report-open')!.attrs['aria-disabled']).not.toBe('true');
    expect(html.indexOf('data-testid="report-open-started"')).toBeGreaterThan(html.indexOf('data-testid="report-open"'));
    expect(html.indexOf('data-testid="report-open-started"')).toBeLessThan(html.indexOf('data-testid="report-open-copy"'));
  });
  it('STORY-057 AC-6 offline: Download is aria-disabled and described by "Needs a connection"', () => {
    const html = screen({}, { online: false });
    expect(byId(html, 'report-open')!.attrs['aria-disabled']).toBe('true');
    expect(byId(html, 'report-open')!.attrs['aria-describedby']).toContain('report-open-offline');
    expect(byId(html, 'report-open')!.attrs['aria-describedby']).toContain('report-open-copy');
    expect(at(html, 'report-open-offline')).toBe('Needs a connection');
  });
  it('STORY-057 AC-6 failure and limit sentences; the button is enabled again', () => {
    expect(at(screen({}, { status: 'openError' }), 'report-open-error')).toBe('We could not get this file. Try again.');
    expect(at(screen({}, { status: 'openLimit' }), 'report-open-limit')).toBe('You have opened many files in the last hour. Try again later.');
    expect(byId(screen({}, { status: 'openError' }), 'report-open')!.attrs['aria-disabled']).not.toBe('true');
  });
  it('STORY-057 AC-6 in Trash while open: the sentence with the days, and no Download', () => {
    const html = screen({ inTrash: { daysLeft: 22 } });
    expect(at(html, 'report-in-trash')).toContain('In Trash. Deleted permanently in 22 days.');
    expect(all(html, (e) => e.attrs['data-testid'] === 'report-open')).toHaveLength(0);
  });
  it('STORY-057 AC-6 no control that opens something not built yet: only Back and Download; no img, no canvas', () => {
    const html = screen({ values: { read: 3, checked: 0, waiting: 3 } });
    const controls = all(html, (e) => ['a', 'button', 'input', 'select'].includes(e.tag) && !(e.attrs['data-testid'] ?? '').startsWith('nav-')).map((e) => e.attrs['data-testid']);
    expect([...controls].sort()).toEqual(['report-back', 'report-open']);
    expect(all(html, (e) => e.tag === 'img' || e.tag === 'canvas')).toHaveLength(0);
    expect(pageText(html)).not.toMatch(/See on report|Check values|Check them|Edit|Change type|Move to Trash/);
  });
  it('STORY-057 AC-6 the disclaimer footer is present and after the Activity line', () => {
    const html = screen();
    expect(all(html, (e) => e.attrs['data-testid'] === 'disclaimer-footer')).toHaveLength(1);
    expect(html.lastIndexOf('disclaimer-footer')).toBeGreaterThan(html.lastIndexOf('report-open-note'));
  });
  it('STORY-057 AC-6 states: loading, error with retry, gone with Back', () => {
    expect(all(screen({}, { status: 'loading' }), (e) => e.attrs['data-testid'] === 'report-loading')).toHaveLength(1);
    expect(all(screen({}, { status: 'error' }), (e) => ['report-error', 'report-retry'].includes(e.attrs['data-testid'] ?? ''))).toHaveLength(2);
    const gone = screen({}, { status: 'gone' });
    expect(at(gone, 'report-gone')).toBe('This report is not available any more.');
    expect(all(gone, (e) => e.attrs['data-testid'] === 'report-back')).toHaveLength(1);
  });
  it('STORY-057 AC-6 a hostile lab name is text, not markup', () => {
    const html = screen({ lab: '<img src=x onerror=alert(1)>' });
    expect(all(html, (e) => e.tag === 'img')).toHaveLength(0);
    expect(pageText(html)).toContain('<img src=x onerror=alert(1)>');
  });
});
