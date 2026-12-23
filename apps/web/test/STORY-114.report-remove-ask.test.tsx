// STORY-114 AC15 (and the line of AC1): who can remove a report or a value that does not belong here. Made-up names.
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportScreen, type ReportScreenProps } from '../src/reports/ReportScreen.tsx';
import { RemoveLine } from '../src/corrections/RemoveLine.tsx';

const html = (node: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>);
const report = { id: 'd-1', type: 'lab_report', documentDate: '2026-06-14', lab: null, doctor: null, personName: 'Test Person', adder: { kind: 'former' as const }, addedOn: '2026-06-15', pages: 1, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };
const screen = (o: Partial<ReportScreenProps>) => html(<ReportScreen report={report} onBack={() => {}} onOpen={() => {}} onRetry={() => {}} {...o} />);

afterEach(() => vi.unstubAllEnvs());

describe('STORY-114 AC15 the line on the report page', () => {
  it('STORY-114 names the contact for a person who may change the report, also when no value was read, and offline', () => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', ' Test Contact ');
    for (const online of [true, false]) {
      const out = screen({ mayChange: true, online });
      expect(out).toContain('data-testid="report-remove-ask"');
      expect(out).toContain('ask Test Contact, who runs this app, to remove it.');
      expect(out.indexOf('report-remove-ask')).toBeLessThan(out.indexOf('disclaimer-footer'));
    }
  });
  it.each(['', '   '])('STORY-114 with the name "%s" it names nobody and leaves no gap', (name) => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', name);
    expect(screen({ mayChange: true })).toContain('If this report does not belong here, ask the person who runs this app to remove it.');
  });
  it('STORY-114 is not shown to others, nor while the report loads, failed or is not available', () => {
    expect(screen({})).not.toContain('report-remove-ask');
    for (const status of ['loading', 'error', 'offline', 'gone'] as const) expect(screen({ mayChange: true, status })).not.toContain('report-remove-ask');
  });
  it('STORY-114 AC1 the line for a value is text with an unnamed icon: no button, no link', () => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', '');
    const out = html(<RemoveLine about="value" />);
    expect(out).toContain('If this value does not belong here, ask the person who runs this app to remove it.');
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/<(button|a)\b/);
  });
});
