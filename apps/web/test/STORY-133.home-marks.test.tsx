// STORY-133 AC2, STORY-028 AC-1, AC-4 (web): what the card of Home said of a result is said of a row in Standard too: High and Low have a word, a shape and their own colour, also where no bar can be drawn; a value that
// was reported in another unit says so; a deleted report is named. Drawn to text; made-up values.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSummary, summaryConfig, type ChartRow, type ListedValue } from '@fhr/core';
import { LaptopResults } from '../src/summary/LaptopResults.tsx';
import { PhoneResults } from '../src/summary/PhoneResults.tsx';
import { LaptopValues } from '../src/reports/LaptopValues.tsx';
import { PhoneValues } from '../src/reports/PhoneValues.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const noop = () => {};
const row = (id: string, marker_code: string, value: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id, profile_id: 'p', document_id: `doc-${id}`, page_no: 1, marker_code, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: '2026-12-12', verification_status: 'confirmed', source_deleted: false, ...o,
});
const draw = (rows: ChartRow[], phone: boolean) => {
  const p = { summary: buildSummary(rows, summaryConfig), none: '', onOpen: noop, hrefOf: () => '/trends', onSee: noop, focusCode: null };
  return renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{phone ? <PhoneResults {...p} /> : <LaptopResults {...p} rows={rows} />}</I18nextProvider>);
};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replaceAll('&lt;', '<').trim();
/** The markup of one row. */
const rowOf = (html: string, code: string) => html.slice(html.indexOf(`data-testid="summary-card-${code}"`)).split(/<\/li>|(?=<div [^>]*role="option")|<article/)[0]!;
const none = { ref_low: null, ref_high: null, ref_range_text: null };

describe.each([['laptop', false], ['phone', true]] as const)('STORY-133 STORY-028 a row of Home, on a %s', (_name, phone) => {
  it.each([['High', 'H', 'high'], ['Low', 'L', 'low']] as const)('STORY-133 AC2 STORY-028 AC-4 %s by the mark of the paper alone, with no range and so no bar: the row has the word and a triangle', (word, flag, side) => {
    const r = rowOf(draw([row('a', 'CHOL_TOTAL', '212', { ...none, flag })], phone), 'CHOL_TOTAL');
    expect(text(r)).toContain(word); expect(r).not.toContain('summary-rangeline-');
    expect(r, 'the triangle of the word').toContain(`data-status="${side}"`);
  });
  it('STORY-133 AC32 every row is unverified, and one has no bar: that row keeps the word, as it has no hollow mark on a bar', () => {
    const html = draw([row('a', 'CHOL_TOTAL', '212', { verification_status: 'auto_accepted' }), row('b', 'TG', '250', { ...none, flag: 'H', verification_status: 'auto_accepted' })], phone);
    expect(html).toContain('data-testid="summary-out-unverified"'); expect(rowOf(html, 'TG')).not.toContain('summary-rangeline-');
    expect(rowOf(html, 'TG')).toContain('data-testid="summary-unverified-TG"'); expect(rowOf(html, 'CHOL_TOTAL')).not.toContain('data-testid="summary-unverified-CHOL_TOTAL"');
  });
  it('STORY-133 STORY-084 a result whose report was deleted says so on its row, seen and heard, and no other does', () => {
    const html = draw([row('a', 'CHOL_TOTAL', '212', { source_deleted: true }), row('b', 'TG', '250')], phone);
    expect(text(rowOf(html, 'CHOL_TOTAL'))).toContain('Source deleted'); expect(text(rowOf(html, 'TG'))).not.toContain('Source deleted');
  });
  it('STORY-133 STORY-028 AC-2 the change since the result before is heard with the row, in numbers and with no judgement', () => {
    const r = rowOf(draw([row('a', 'LDL_C', '145', { taken_on: '2026-01-10' }), row('b', 'LDL_C', '130')], phone), 'LDL_C');
    expect(r).toContain('Down 15'); expect(r).toContain('since 10 Jan 2026'); expect(r).not.toMatch(/better|worse|improv/i);
  });
});

describe('STORY-133 a value of a report', () => {
  it.each([['a laptop', LaptopValues], ['a phone', PhoneValues]] as const)('STORY-133 AC14 STORY-015 on %s High by the mark of the paper alone, with no range and so no bar: the word and a triangle', (_name, List) => {
    const v = { id: 'v1', code: 'CHOL_TOTAL', name: 'Total cholesterol', value: '212', unit: 'mg/dL', range: null, limits: null, state: 'high', unverified: false, waiting: false, pageNo: 1, box: null } as unknown as ListedValue;
    const html = renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}><List documentId="d" token={async () => null} status="ready" values={[v]} date="12 Dec 2026" inTrash={false} online pages={1} line={null} onRetry={noop} onPage={noop} /></I18nextProvider>);
    const state = /data-testid="report-value-status-v1"[^>]*>([\s\S]*?)<\/span>/.exec(html)![1]!;
    expect(state).toContain('High'); expect(state, 'the shape stands with the word').toContain('data-status="high"');
  });
});

describe('STORY-133 what stands large beside the list', () => {
  it('STORY-133 AC4 STORY-028 AC-1 a value reported in another unit: the number in ours, "Reported as" with the paper\'s, and both ranges', () => {
    const html = draw([row('a', 'LDL_C', '143.08', { value_original: '3.7', unit_original: 'mmol/L', ref_high: 2.6, ref_range_text: '< 2.6' })], false);
    const panel = text(html.slice(html.indexOf('data-testid="summary-panel"')));
    expect(panel).toContain('143'); expect(panel).toContain('Reported as 3.7 mmol/L'); expect(panel).toMatch(/2\.6 mmol\/L/);
  });
});

describe('STORY-133 STORY-028 AC-4 the colour of High and of Low', () => {
  it('STORY-133 AC2 each has its own colour wherever the word stands: Home, a report, Trends and the page of a test', () => {
    const css = readFileSync(new URL('../src/look.css', import.meta.url), 'utf8');
    for (const at of ['', '.look-val__state', '.look-cell__state', '.look-history li > ']) for (const side of ['high', 'low']) expect(css, `${at} ${side}`).toContain(`\n${at}.look-status--${side} { color: var(--color-${side}); }`);
  });
});
