// STORY-057 AC-6 (UI, mobile, S5-B9): the report screen (DF-3) on Android shows "Added by <name> for <person> on <date>", the header, labels, pages and the values line, and NO "Open file" until S5-B10
// (team lead, 22 Dec 2026). Server render with the react-native stub. Plan: docs/testing/s5/S5-B9.md (RC-6, RC-12, RC-13). Contract: docs/design/contracts/S5-B9.md section 2.
// Contract proposed by the qa-lead: apps/mobile/src/reports/ReportScreen.tsx with the props of apps/web/test/STORY-057.document-uploader.test.tsx (same ids; no onOpen).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
type Props = Parameters<typeof ReportScreen>[0];
const base = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', personName: 'Asha', adder: { kind: 'member' as const, name: 'Ravi' }, addedOn: '2026-06-15', pages: 3, removedPages: 0, labels: [] as string[], handwritten: false, values: { read: 4, checked: 4, waiting: 0 } };
const screen = (report: Partial<Props['report']> = {}, o: Partial<Props> = {}) => render(<ReportScreen report={{ ...base, ...report } as Props['report']} onBack={noop} onRetry={noop} {...o} />);
const calmScreen = (report: Partial<Props['report']> = {}) => render(<LookSizes calm><ReportScreen report={{ ...base, ...report } as Props['report']} onBack={noop} onRetry={noop} /></LookSizes>);
const at = (html: string, id: string) => text(byId(html, id)).replace(/\s+/g, ' ');
const isControl = (e: { tag: string; attrs: Record<string, string> }) => e.tag === 'a' || e.tag === 'button' || e.attrs.role === 'button' || e.attrs.role === 'link';

describe('STORY-057 AC-6 added by (Android)', () => {
  it('STORY-057 AC-6 "Added by Ravi on 15 Jun 2026": plain text, not a control', () => {
    const html = screen();
    expect(at(html, 'report-added-by')).toBe('Added by Ravi on 15 Jun 2026');
    expect(all(byId(html, 'report-added-by')!, isControl)).toHaveLength(0);
  });
  it('STORY-057 AC-6 a deleted adder account: "Added by a former member on 15 Jun 2026"', () => { expect(at(screen({ adder: { kind: 'former' } }), 'report-added-by')).toBe('Added by a former member on 15 Jun 2026'); });
  it('STORY-057 AC-6 the reader added it: "Added by you on 15 Jun 2026"', () => { expect(at(screen({ adder: { kind: 'you' } }), 'report-added-by')).toBe('Added by you on 15 Jun 2026'); });
});

describe('STORY-057 AC-6 header, labels, values line (Android)', () => {
  it('STORY-057 AC-6 title, undated title, date not found', () => {
    expect(at(screen(), 'report-title')).toBe('Lab report');
    expect(at(screen(), 'report-date')).toBe('14 Jun 2026');
    const undated = screen({ documentDate: null });
    expect(at(undated, 'report-title')).toBe('Lab report');
    expect(at(undated, 'report-date')).toBe('Date of report: not found');
  });
  it('STORY-057 AC-6 the header texts are in the contract order', () => {
    const ids = all(screen({ labels: ['not_optimised'], handwritten: true, removedPages: 2, values: { read: 3, checked: 3, waiting: 0, notDrawn: 1 } as never }), (e) => /^report-(title|person|added-by|type|date|lab|doctor|chip-not-optimised|chip-handwritten|pages|removed-pages|values-line)$/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']);
    expect(ids).toEqual(['report-title', 'report-date', 'report-lab', 'report-doctor', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-added-by', 'report-removed-pages', 'report-values-line']);
  });
  it('STORY-057 AC-6 a report with no date says its values cannot show in Trends, and never that they are on the charts', () => {
    for (const values of [{ read: 4, checked: 4, waiting: 0 }, { read: 5, checked: 3, waiting: 2 }, { read: 5, checked: 0, waiting: 5 }]) {
      const line = at(screen({ documentDate: null, values }), 'report-values-line');
      expect(line).toContain('This report has no date, so its values cannot show in Trends.');
      expect(line).not.toMatch(/on the charts|(is|are) in Trends/);
    }
  });
  it('STORY-057 AC-6 the values line, five cases (the first three in Calm; in Standard the page shows them by itself, STORY-132)', () => {
    for (const values of [{ read: 5, checked: 0, waiting: 5 }, { read: 5, checked: 3, waiting: 2 }, { read: 4, checked: 4, waiting: 0 }]) {
      const html = screen({ values });
      expect(byId(html, 'report-values-line')).toBeNull();
      if (values.waiting > 0) expect(text(byId(html, 'report-values-waiting'))).toBe(`${values.waiting} values to check`); else expect(byId(html, 'report-values-waiting')).toBeNull();
    }
    expect(at(calmScreen({ values: { read: 5, checked: 0, waiting: 5 } }), 'report-values-line')).toContain('5 values were read from this report. They are waiting to be checked.');
    expect(at(calmScreen({ values: { read: 5, checked: 3, waiting: 2 } }), 'report-values-line')).toContain('3 values are in Trends. 2 values are waiting to be checked.');
    expect(at(calmScreen({ values: { read: 4, checked: 4, waiting: 0 } }), 'report-values-line')).toContain('4 values are in Trends.');
    expect(at(screen({ values: { read: 0, checked: 0, waiting: 0 } }), 'report-values-line')).toContain('The app has no values from this report. If it has test results, check them on your own copy.');
    expect(at(screen({ photo: true, values: { read: 0, checked: 0, waiting: 0 } }), 'report-values-line')).toContain('The app did not read values from this file. If it has test results, check them on your own copy.');
  });
});

describe('STORY-057 AC-6 Android has no Open file until S5-B10, and nothing else that opens something not built yet', () => {
  it('STORY-057 AC-6 none of the open-file ids is rendered, in any state, online or offline', () => {
    const gone = ['report-open', 'report-opening', 'report-open-copy', 'report-open-started', 'report-open-note', 'report-open-error', 'report-open-limit', 'report-open-offline'];
    for (const o of [{}, { online: false }, { status: 'openError' }, { status: 'openLimit' }, { status: 'opening' }, { status: 'openStarted' }] as Array<Partial<Props>>) {
      expect(all(screen({}, o), (e) => gone.includes(e.attrs['data-testid'] ?? '')), JSON.stringify(o)).toHaveLength(0);
    }
    expect(pageText(screen())).not.toMatch(/Open file|Download|Opening a report is saved|sees in Activity|saves a copy/);
  });
  it('STORY-057 AC-6 the only controls on the screen are Back and the "Read more" of the disclaimer; no thumbnails, value list, edit, "See on report", "Check values"', () => {
    const html = screen({ values: { read: 3, checked: 0, waiting: 3 } });
    expect(all(html, isControl).map((e) => e.attrs['data-testid'])).toEqual(['report-back', 'disclaimer-more']);
    expect(pageText(html)).not.toMatch(/See on report|Check values|Check them|Edit|Change type|Move to Trash/);
  });
  it('STORY-057 AC-6 in Trash while open: the sentence with the days', () => { expect(at(screen({ inTrash: { daysLeft: 22 } }), 'report-in-trash')).toContain('In Trash. Deleted permanently in 22 days.'); });
  it('STORY-057 AC-6 the disclaimer footer is present', () => { expect(all(screen(), (e) => e.attrs['data-testid'] === 'disclaimer-footer')).toHaveLength(1); });
  it('STORY-057 AC-6 states: loading, error with retry, gone with Back', () => {
    expect(all(screen({}, { status: 'loading' }), (e) => e.attrs['data-testid'] === 'report-loading')).toHaveLength(1);
    expect(all(screen({}, { status: 'error' }), (e) => ['report-error', 'report-retry'].includes(e.attrs['data-testid'] ?? ''))).toHaveLength(2);
    expect(at(screen({}, { status: 'gone' }), 'report-gone')).toBe('This report is not available any more.');
  });
});
