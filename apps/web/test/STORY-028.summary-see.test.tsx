// STORY-028 AC-8: "See on report" on a Home card, a second target beside the card and never inside it (contract S5-B8, addendum). Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSummary, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';

const row = (o: Partial<ChartRow> = {}): ChartRow => ({ id: 'v1', profile_id: 'p1', document_id: 'd1', page_no: 2, marker_code: 'LDL_C', value_normalised: 160, unit_normalised: 'mg/dL', value_original: '160', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o });
const view = (r: ChartRow) => ({ kind: 'content' as const, summary: buildSummary([r], { keyMarkers: ['LDL_C'], caps: { out: 5, latest: 6 } }) });
const html = (r: ChartRow, o: { see?: boolean; online?: boolean } = {}) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion view={view(r)} online={o.online ?? true} onOpenCard={() => {}} hrefOf={() => '/trends'} page={o.see === false ? undefined : () => null} /></I18nextProvider>);

describe('STORY-028 AC-8 See on report on a summary card (web)', () => {
  it('STORY-028 AC-8 a button after the card link, not inside it, named with the test and date', () => {
    const h = html(row());
    const link = h.slice(h.indexOf('<a '), h.indexOf('</a>'));
    expect(link).toContain('summary-card-LDL_C');
    expect(link).not.toContain('summary-see-');
    expect(h.indexOf('summary-see-LDL_C')).toBeGreaterThan(h.indexOf('</a>'));
    expect(h).toMatch(/<button[^>]*data-testid="summary-see-LDL_C"[^>]*aria-label="See on report: LDL cholesterol, 14 Jun 2026"[^>]*>See on report<\/button>/);
  });
  it('STORY-028 AC-8 offline the button stays, off, with "Needs a connection" under it', () => {
    const h = html(row(), { online: false });
    expect(h).toMatch(/<button[^>]*data-testid="summary-see-LDL_C"[^>]*aria-disabled="true"/);
    expect(h.slice(h.indexOf('summary-see-LDL_C'))).toContain('Needs a connection');
  });
  it('STORY-028 AC-8 not drawn for a deleted source, or with no way to open the page', () => {
    expect(html(row({ source_deleted: true }))).not.toContain('summary-see-');
    expect(html(row(), { see: false })).not.toContain('summary-see-');
  });
});
