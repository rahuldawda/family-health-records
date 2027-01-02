// STORY-133 (web): Home on a laptop in the new look: three groups as lists, the chosen test beside them, one line at the top. Drawn to text; measured in the browser (e2e/web/STORY-133-new-look.spec.ts). Made-up values.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSummary, summaryConfig, type ChartRow } from '@fhr/core';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';
import { HomeScreen } from '../src/HomeScreen.tsx';
import { Disclaimer } from '../src/look/Disclaimer.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
let n = 0;
const row = (marker_code: string, value: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id: `r${String(++n).padStart(4, '0')}`, profile_id: 'p', document_id: 'd', page_no: 1, marker_code, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null, taken_on: '2026-12-12', verification_status: 'confirmed', source_deleted: false, ...o,
});
const none = { ref_low: null, ref_high: null, ref_range_text: null };
const rows = [
  row('GLU_FASTING', '91', { taken_on: '2026-06-14' }), row('GLU_FASTING', '118'), row('GLU_PP', '164', { verification_status: 'auto_accepted' }), row('TG', '60', { taken_on: '2026-06-14' }),
  row('UREA', '80'), row('CREAT', '75', { taken_on: '2026-06-14' }), row('URIC_ACID', '5.1', none),
];
const region = (rs: ChartRow[] = rows, props = {}) => draw(<SummaryRegion view={{ kind: 'content', summary: buildSummary(rs, summaryConfig), rows: rs }} laptop onOpenCard={() => {}} hrefOf={() => '/trends'} {...props} />);
const part = (html: string, id: string) => { const at = html.indexOf(`data-testid="${id}"`); expect(at, id).toBeGreaterThan(-1); return html.slice(at); };
const option = (html: string, code: string) => { const at = html.indexOf(`data-testid="summary-card-${code}"`); const open = html.lastIndexOf('<div', at); return html.slice(open, html.indexOf('</div>', at)); };
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('STORY-133 Home on a laptop (web)', () => {
  it('STORY-133 AC1 three groups in this order, each a list of its own; every result is in one of them and none is hidden behind "Show all"', () => {
    const html = region();
    const at = ['summary-out"', 'summary-latest"', 'summary-other"'].map((id) => html.indexOf(`data-testid="${id}`));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html.match(/role="option"/g)).toHaveLength(6);
    expect(html.match(/role="listbox"/g)).toHaveLength(3);
    expect(html).not.toContain('summary-out-more');
    for (const [id, codes] of [['summary-out', ['GLU_FASTING', 'GLU_PP', 'TG']], ['summary-latest', ['UREA', 'CREAT']], ['summary-other', ['URIC_ACID']]] as const) for (const c of codes) expect(part(html, id)).toContain(`summary-card-${c}"`);
  });
  it('STORY-133 AC2 a row says the short name, the number, the unit, the range and the word; an older one its date; an unchecked one "Unverified" with a hollow mark', () => {
    const html = region();
    expect(text(option(html, 'GLU_FASTING'))).toBe('Glucose, fasting 118 mg/dL 70 to 100 High');
    expect(text(option(html, 'GLU_PP'))).toBe('Glucose, after meal Unverified 164 mg/dL 70 to 100 High');
    expect(option(html, 'GLU_PP')).toContain('data-hollow="true"');
    expect(text(option(html, 'TG'))).toBe('Triglycerides Older, 14 Jun 2026 60 mg/dL 70 to 100 Low');
    expect(text(part(html, 'summary-latest'))).toContain('Older, 14 Jun 2026');
    expect(text(option(html, 'URIC_ACID'))).toBe('Uric acid 5.1 mg/dL No range on report');
    expect(option(html, 'URIC_ACID')).not.toContain('range-line');
  });
  it('STORY-133 AC3 a screen reader hears the full name, the status and the range of each row, and one row of a list takes Tab', () => {
    const html = region();
    expect(option(html, 'GLU_PP')).toContain('aria-label="Glucose, after meal Unverified 164 mg/dL 70 to 100 High, Glucose, post-prandial (2 hours after meal), milligrams per decilitre, report range 70 to 100, 12 Dec 2026, First result"');
    expect(html.match(/tabindex="0"[^>]*data-testid="summary-card-/g)).toHaveLength(3);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(option(html, 'GLU_FASTING')).toContain('aria-selected="true"');
  });
  it('STORY-133 AC4 the chosen test is large beside the list, with its status, range, date and chart, and its name leads to the test', () => {
    const panel = part(region(), 'summary-panel');
    expect(text(panel.slice(0, panel.indexOf('</article>')))).toMatch(/^.*Glucose, fasting 118 mg\/dL High 70 to 100 12 Dec 2026 100 70 2026/);
    expect(panel).toContain('data-testid="summary-panel-open"');
    expect(panel).toContain('aria-label="Glucose, fasting: 14 Jun 2026 91 In range, 12 Dec 2026 118 High"');
    expect(part(region(rows, { onOpenCard: undefined }), 'summary-panel')).not.toContain('summary-panel-open');
  });
  it('STORY-133 AC5 nothing High or Low: the heading and the sentence stay, and the first result in range is shown large', () => {
    const html = region([row('UREA', '80')]);
    expect(text(part(html, 'summary-out-none'))).toMatch(/^.*No High or Low in the latest results\./);
    expect(text(part(html, 'summary-panel'))).toContain('Urea 80 mg/dL In range 70 to 100');
  });
  it('STORY-133 AC5 what nobody can place is still said first: High or Low values Home cannot draw', () => {
    const html = region([row('UREA', '80'), row('TG', '900', { taken_on: null })]);
    expect(html.indexOf('summary-not-shown-flagged')).toBeGreaterThan(-1);
    expect(html.indexOf('summary-not-shown-flagged')).toBeLessThan(html.indexOf('summary-panel'));
  });
  it('STORY-133 AC6 the page has one title, the emergency card and the way to add a report in one line, before the results', () => {
    const html = draw(<HomeScreen laptop onOpenEmergency={() => {}} upload={<button type="button" data-testid="add-report" />} footer={<Disclaimer />} />);
    expect(html.match(/<h1/g)).toHaveLength(1);
    const top = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    for (const id of ['home-title', 'home-emergency', 'add-report']) expect(top).toContain(`data-testid="${id}"`);
    expect(text(html)).toContain('Not a medical device. Numbers can be wrong. Always consult a doctor. Read more');
  });
  it('STORY-133 AC7 nothing of a theme but the card, the filled button and a tick: no rule of the new parts colours anything else with it', () => {
    const css = readFileSync(new URL('../src/look.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const themed = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /--color-(card|accent|on-accent)/.test(m[2]!)).map((m) => m[1]!.trim());
    expect(themed.length).toBeGreaterThan(0);
    for (const s of themed) expect(s).toMatch(/card|blank|engraved|ec-|--fill|btn-primary|tick|dot|swatch|look-nothing|upload-person input/);
  });
});
