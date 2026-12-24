// STORY-015, STORY-014, STORY-114 (web unit): a number beside a printed range the app cannot read shows and says no status; the printed range stays. Synthetic.
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { listReportValues, type CorrectionState, type CorrectionStore, type CorrectionValue, type ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ReportValues } from '../src/reports/ReportValues.tsx';
import { ReadBlock } from '../src/review/parts.tsx';
import { ValueStep } from '../src/corrections/ValueSheet.tsx';
import { byId, text } from './helpers/html.ts';

const noop = () => {};
const html = (node: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>).replace(/<!-- -->/g, '');
const value = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL', refRangeText: 'Desirable < 200', refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'confirmed', ...o });
const noStatus = /No range on report|In range|>High<|>Low<|Can.t tell/;

describe('STORY-015 a number beside a printed range the app cannot read (web)', () => {
  it('STORY-015 the report page shows the value and the printed range, with no status', () => {
    const out = html(<ReportValues status="ready" values={listReportValues([value()])} date="14 Jun 2026" inTrash={false} online calm={false} onSee={noop} onRetry={noop} />);
    expect(text(byId(out, 'report-value-value-v-1'))).toBe('182 mg/dL');
    expect(text(byId(out, 'report-value-range-v-1'))).toContain('Desirable');
    expect(byId(out, 'report-value-status-v-1')).toBeNull();
    expect(out).not.toMatch(noStatus);
  });
  it('STORY-014 "Values to check" shows and speaks no status, and says the printed range once', () => {
    const out = html(<ReadBlock value={value({ status: 'pending' })} calm={false} />);
    expect(byId(out, 'review-read-status')).toBeNull();
    expect(text(byId(out, 'review-read-range'))).toContain('Desirable');
    expect(byId(out, 'review-read')!.attrs['aria-label']).toMatch(/ 182 mg\/dL, report range Desirable [^,]*200, unverified$/);
    expect(out).not.toMatch(noStatus);
  });
  it('STORY-114 the Correct sheet shows the value and the printed range, with no status', () => {
    const v: CorrectionValue = { ...value(), version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14' };
    const state = { status: 'ready', value: v, step: 'value', fields: { markerCode: v.markerCode, value: '182', unit: 'mg/dL' }, signs: [''], fieldIssue: null, reasonCode: null, reasonText: '', reasonIssue: null, saving: false, problem: null, done: false, saved: 0, focusSeq: 0 } as unknown as CorrectionState;
    const out = html(<ValueStep state={state} store={{} as CorrectionStore} value={v} online calm={false} personName="Asha" corrected={false} picture={null} />);
    expect(out).toContain('Report range Desirable');
    expect(out).not.toContain('value-status');
    expect(out).not.toMatch(noStatus);
  });
});
