// STORY-133 (web): what Home says once, and where a date leads (clinical and compliance decisions of 2 January 2027). Drawn to text; made-up values.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSummary, summaryConfig, type ChartRow } from '@fhr/core';
import { LaptopResults } from '../src/summary/LaptopResults.tsx';
import { PhoneResults } from '../src/summary/PhoneResults.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const noop = () => {};
const row = (id: string, marker_code: string, value: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id, profile_id: 'p', document_id: `doc-${id}`, page_no: 2, marker_code, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: '2026-12-12', verification_status: 'auto_accepted', source_deleted: false, ...o,
});
const all = [row('a', 'CHOL_TOTAL', '212'), row('b', 'LDL_C', '142', { ref_high: 100, ref_range_text: '< 100' }), row('c', 'TG', '146'), row('d', 'GLU_FASTING', '90', { ref_high: null, ref_range_text: null })];
const draw = (rows: ChartRow[], phone: boolean) => {
  const p = { summary: buildSummary(rows, summaryConfig), none: '', onOpen: noop, hrefOf: () => '/trends', onSee: noop, focusCode: null };
  return renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{phone ? <PhoneResults {...p} /> : <LaptopResults {...p} rows={rows} />}</I18nextProvider>);
};
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);

describe.each([['laptop', false], ['phone', true]] as const)('STORY-133 Home, on a %s', (_name, phone) => {
  it('STORY-133 AC32 nobody has checked any row: the heading says it once, the rows keep the hollow mark, and a listener hears it on each', () => {
    const html = draw(all, phone);
    expect([has(html, 'summary-out-unverified'), has(html, 'summary-latest-unverified')]).toEqual([true, true]);
    for (const code of ['CHOL_TOTAL', 'LDL_C', 'TG']) expect(has(html, `summary-unverified-${code}`), code).toBe(false);
    expect(html).toContain('data-hollow="true"');
    expect(html.match(/Unverified/g)!.length).toBeGreaterThanOrEqual(4);
    expect(has(html, 'summary-unverified-GLU_FASTING'), 'no range, so no bar and no hollow mark: the word stays').toBe(true);
  });
  it('STORY-133 AC32 one checked row: no heading says it, and the word stands on each of the others', () => {
    const html = draw(all.map((r) => (r.id === 'a' ? { ...r, verification_status: 'confirmed' as const } : r)), phone);
    expect([has(html, 'summary-out-unverified'), has(html, 'summary-unverified-CHOL_TOTAL'), has(html, 'summary-unverified-LDL_C')]).toEqual([false, false, true]);
    expect(has(html, 'summary-latest-unverified')).toBe(true);
  });
});

describe('STORY-133 the way to the report (web)', () => {
  it('STORY-133 AC31 in the large part the date is a link to the page with the row, spoken with the test and the date; a deleted report has none', () => {
    const seen = /<a class="look-date-link look-panel__date" href="\/reports\/(doc-.)\/page\/2\?row=." data-testid="summary-panel-see" aria-label="See on report: ([^"]+), 12 Dec 2026">12 Dec 2026<svg [^>]*aria-hidden="true"/.exec(draw(all, false));
    expect([seen?.[1], seen?.[2]]).toEqual(['doc-a', 'Total cholesterol']);
    expect(draw(all.map((r) => ({ ...r, source_deleted: true })), false)).toMatch(/<span class="look-panel__date" data-testid="summary-panel-see">12 Dec 2026<\/span>/);
  });
});
