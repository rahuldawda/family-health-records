// STORY-015, STORY-014 (Android unit): a number beside a printed range the app cannot read shows and says no status; the printed range stays. Synthetic.
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { listReportValues, type ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ReadBlock } = await import('../src/review/parts.tsx');
const { ReportValues } = await import('../src/reports/ReportValues.tsx');

const noop = () => {};
const html = (node: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>);
const value = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL', refRangeText: 'Desirable < 200', refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'confirmed', ...o });

describe('STORY-015 a number beside a printed range the app cannot read (Android)', () => {
  it('STORY-015 the report page shows the value and the printed range, with no status', () => {
    const out = html(<ReportValues status="ready" values={listReportValues([value()])} date="14 Jun 2026" inTrash={false} onSee={noop} onRetry={noop} />);
    expect(text(byId(out, 'report-value-v-1'))).toContain('182 mg/dL'); // the number and its unit stand under each other in the look (STORY-132)
    expect(text(byId(out, 'report-value-range-v-1'))).toContain('Desirable');
    expect(byId(out, 'report-value-status-v-1')).toBeNull();
    expect(out).not.toContain('No range on report');
  });
  it('STORY-014 "Values to check" shows and speaks no status, and says the printed range once', () => {
    const out = html(<ReadBlock value={value({ status: 'pending' })} />);
    expect(byId(out, 'review-read-status')).toBeNull();
    expect(text(byId(out, 'review-read-range'))).toContain('Desirable');
    expect(JSON.stringify(byId(out, 'review-read')!.attrs)).toMatch(/182 mg\/dL, report range Desirable [^,"]*200, unverified/);
    expect(out).not.toContain('No range on report');
  });
});
