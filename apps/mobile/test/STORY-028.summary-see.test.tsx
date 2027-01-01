// STORY-028 AC-8 (Android): "See on report" on a Home card, beside the card and never inside it (contract S5-B8, addendum). Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSummary, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements, pageText } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('../src/summary/Glyph.tsx', () => ({ SummaryGlyph: () => null }));
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

const row = (o: Partial<ChartRow> = {}): ChartRow => ({ id: 'v1', profile_id: 'p1', document_id: 'd1', page_no: 2, marker_code: 'LDL_C', value_normalised: 160, unit_normalised: 'mg/dL', value_original: '160', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o });
const view = (r: ChartRow) => ({ kind: 'content' as const, summary: buildSummary([r], { keyMarkers: ['LDL_C'], caps: { out: 5, latest: 6 } }) });
const html = (r: ChartRow, o: { see?: boolean; online?: boolean } = {}) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion look="calm" view={view(r)} online={o.online ?? true} onOpenCard={() => {}} page={o.see === false ? undefined : () => null} /></I18nextProvider>);

// Calm's card; in Standard the button is on the test's own page (STORY-132)
describe('STORY-028 AC-8 See on report on a summary card (Android)', () => {
  it('STORY-028 AC-8 a button after the card, not inside it, with the test and date as its hint', () => {
    const h = html(row());
    const see = by(h, 'summary-see-LDL_C')!;
    expect(see.text).toBe('See on report');
    expect(String(see.props.accessibilityHint)).toBe('See on report: LDL cholesterol, 14 Jun 2026');
    const card = by(h, 'summary-card-LDL_C')!;
    expect(card.text).not.toContain('See on report');
    expect(see.at).toBeGreaterThan(card.at);
  });
  it('STORY-028 AC-8 offline the button stays, off, with "Needs a connection" under it', () => {
    const h = html(row(), { online: false });
    expect(by(h, 'summary-see-LDL_C')!.props.accessibilityState).toEqual({ disabled: true });
    expect(pageText(h)).toContain('Needs a connection');
  });
  it('STORY-028 AC-8 not drawn for a deleted source, or with no way to open the page', () => {
    for (const h of [html(row({ source_deleted: true })), html(row(), { see: false })]) expect(elements(h).some((e) => e.id?.startsWith('summary-see-'))).toBe(false);
  });
});
