// STORY-028 (developer tests, web unit): the summary region as markup. The qa-lead's acceptance tests are separate files.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSummary, summaryConfig, type ChartRow, type SummaryView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { SummarySlot } from '../src/home/SummarySlot.tsx';
import { SummaryValue, type SummaryContextValue } from '../src/summary/SummaryProvider.tsx';

const i18n = createI18n({ locale: 'en-IN' }).instance;
let n = 0;
const v = (code: string, date: string, value: number, extra: Partial<ChartRow> = {}): ChartRow => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, profile_id: 'p', document_id: 'd', page_no: 1, marker_code: code, value_normalised: value, unit_normalised: 'mg/dL', value_original: String(value),
  unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: null, flag: null, taken_on: date, verification_status: 'confirmed', source_deleted: false, ...extra,
});
const ctx = (view: SummaryView, o: Partial<SummaryContextValue> = {}): SummaryContextValue => ({ personId: 'p1', personName: 'Asha', view, online: true, retry: () => {}, mayConfirm: null, ...o });
const draw = (view: SummaryView, o: Partial<SummaryContextValue> = {}, look: 'standard' | 'calm' = 'standard') => renderToString(<I18nextProvider i18n={i18n}><SummaryValue value={ctx(view, o)}><SummarySlot look={look} /></SummaryValue></I18nextProvider>);
const ids = (html: string) => [...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]!);
const content = (rows: ChartRow[]): SummaryView => ({ kind: 'content', summary: buildSummary(rows, summaryConfig) });

describe('STORY-028 AC-4 the region', () => {
  it('STORY-028 AC-4 no provider: nothing is drawn', () => {
    expect(renderToString(<I18nextProvider i18n={i18n}><SummarySlot /></I18nextProvider>)).toBe('');
  });
  it('STORY-028 AC-4 no person yet: nothing is drawn', () => {
    expect(draw({ kind: 'loading' }, { personId: null })).toBe('');
  });
  it('STORY-028 AC-4 loading shows only the loading line', () => {
    expect(ids(draw({ kind: 'loading' }))).toEqual(['summary', 'summary-loading']);
  });
  it('STORY-028 AC-4 Out of range comes before Latest results; a card has the status triple and one accessible name', () => {
    const html = draw(content([v('LDL_C', '2026-06-14', 142, { flag: 'H' }), v('HDL_C', '2026-06-14', 50, { ref_low: 40, ref_high: null })]));
    const all = ids(html);
    expect(all.indexOf('summary-out')).toBeLessThan(all.indexOf('summary-latest'));
    expect(all).toContain('summary-status-LDL_C-icon-arrow_upward');
    expect(all).toContain('summary-status-LDL_C-word');
    expect(all).toContain('summary-change-LDL_C');
    expect(all.some((i) => i.startsWith('summary-change-LDL_C-icon-'))).toBe(false); // first result: no icon
    expect(html).toContain('aria-label="LDL cholesterol 142 milligrams per decilitre, High');
    expect(html).toContain('First result');
    expect(html).not.toContain('href=');
  });
  it('STORY-028 AC-4 None out of range with the check icon when only in-range values exist', () => {
    const html = draw(content([v('HDL_C', '2026-06-14', 50, { ref_low: 40, ref_high: null })]));
    expect(ids(html)).toContain('summary-out-none');
    expect(html).toContain('None out of range');
  });
  it('STORY-028 AC-4 a card is a link when the trend screen exists', () => {
    const html = draw(content([v('LDL_C', '2026-06-14', 142, { flag: 'H' })]), { trendHref: (p, c) => `/trends/${p}/${c}` });
    expect(html).toMatch(/<a [^>]*href="\/trends\/p1\/LDL_C"/);
  });
  it('STORY-028 AC-7 an auto-accepted value has the Unverified chip and a trashed source its chip', () => {
    const html = draw(content([v('LDL_C', '2026-06-14', 142, { flag: 'H', verification_status: 'auto_accepted', source_deleted: true })]));
    expect(ids(html)).toEqual(expect.arrayContaining(['summary-unverified-LDL_C', 'summary-deleted-LDL_C']));
    expect(html).toContain('Unverified');
    expect(html).toContain('Source deleted');
  });
  it('STORY-028 AC-1 Show all appears only above the cap, with the plural words', () => {
    const codes = ['K', 'NA', 'CL', 'CREAT', 'UREA', 'ALT', 'AST'];
    const html = draw(content(codes.map((c, i) => v(c, `2026-06-0${i + 1}`, 500, { flag: 'H' }))));
    expect(ids(html).filter((i) => i.startsWith('summary-card-'))).toHaveLength(5);
    expect(html).toContain('Show all 7 out of range');
  });
  it('STORY-028 AC-7 values still waiting: the panel, and the line under cards', () => {
    expect(draw({ kind: 'waiting', count: 1 })).toContain('1 value from your reports is waiting to be checked.');
    expect(ids(draw({ kind: 'waiting', count: 2 }, { mayConfirm: false }))).toContain('summary-waiting-by');
    expect(ids(draw({ kind: 'waiting', count: 2 }, { mayConfirm: true }))).not.toContain('summary-waiting-by');
    const html = draw(content([v('LDL_C', '2026-06-14', 142, { flag: 'H' }), v('LDL_C', '2026-06-15', 1, { verification_status: 'pending' })]));
    expect(html).toContain('1 value is still waiting to be checked.');
  });
  it('STORY-028 AC-4 the other states', () => {
    expect(ids(draw({ kind: 'empty' }))).toContain('summary-empty');
    expect(ids(draw({ kind: 'empty_read' }))).toContain('summary-empty-read');
    expect(ids(draw({ kind: 'error' }))).toEqual(expect.arrayContaining(['summary-error', 'summary-retry']));
    const off = draw({ kind: 'offline' });
    expect(ids(off)).toEqual(expect.arrayContaining(['summary-offline', 'summary-retry']));
    expect(off).not.toContain('saved copy');
  });
  it('STORY-028 AC-6 no ellipsis, nowrap or fixed height on the summary css', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('.summary') && !l.startsWith('.summary-icon')).join('\n');
    expect(css).not.toMatch(/ellipsis|nowrap|[^-]height:/);
  });
});
