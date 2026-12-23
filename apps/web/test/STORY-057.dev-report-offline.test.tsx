// STORY-057 AC-6 (web, design review): while the button is off for want of a connection, only "Needs a connection" is said, not the earlier failure as well.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportScreen } from '../src/reports/ReportScreen.tsx';
import { byId } from './helpers/html.ts';

const report = { id: 'd1', type: 'lab_report', documentDate: null, lab: null, doctor: null, personName: 'Asha', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 1, removedPages: 0, labels: [] as string[], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };
const screen = (status: 'openError' | 'openLimit', online: boolean) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReportScreen report={report} status={status} online={online} onBack={() => {}} onOpen={() => {}} onRetry={() => {}} /></I18nextProvider>);

describe('STORY-057 AC-6 offline shows one reason', () => {
  for (const [status, id] of [['openError', 'report-open-error'], ['openLimit', 'report-open-limit']] as const) {
    it(`STORY-057 AC-6 ${status}: shown online, not while offline`, () => {
      expect(byId(screen(status, true), id)).not.toBeNull();
      expect(byId(screen(status, false), id)).toBeNull();
      expect(byId(screen(status, false), 'report-open-offline')).not.toBeNull();
    });
  }
});
