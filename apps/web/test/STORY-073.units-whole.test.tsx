// STORY-073 AC3 (developer test, web): Firefox breaks a line after "/", so every drawn unit is one box. The browser behaviour itself is checked by STORY-073-word-split.spec.ts (Firefox runs in CI).
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { wholeUnits } from '../src/Units.tsx';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';
import { PointDetails } from '../src/trends/PointDetails.tsx';
import { content, fine, high } from './helpers/summary-fixtures.ts';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const draw = (node: React.ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>).replaceAll('<!-- -->', '');
const boxed = (html: string, word: string) => html.split(`<span class="unit-whole">${word}</span>`).length - 1;
/** Words with "/" that are drawn outside a box (attributes, such as the accessible name, are not drawn). */
const loose = (html: string) => html.replaceAll(/<span class="unit-whole">[^<]*<\/span>/g, '').replaceAll(/<[^>]*>/g, ' ').match(/\S*[a-z%]\/[a-z]\S*/gi) ?? [];

describe('STORY-073 AC3 a unit is kept in one piece (web)', () => {
  it('STORY-073 AC3 only the words with "/" are boxed, and the characters are the same', () => {
    const html = draw(<p>{wholeUnits('Up 12 mg/dL since 14 Jun 2026, ratio A/G.')}</p>);
    expect(html).toBe('<p>Up 12 <span class="unit-whole">mg/dL</span> since 14 Jun 2026, ratio <span class="unit-whole">A/G.</span></p>');
  });
  it('STORY-073 AC3 the box is not nowrap: a unit wider than the line can still break', () => {
    expect(css).toContain('.unit-whole { display: inline-block; max-width: 100%; }');
  });
  for (const look of ['standard', 'calm'] as const) {
    it(`STORY-073 AC3 the Home cards (${look}): unit, range line and change sentence`, () => {
      const html = draw(<SummaryRegion view={content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')])} look={look} />);
      expect(boxed(html, 'mmol/L')).toBeGreaterThanOrEqual(1);
      expect(boxed(html, 'mg/dL')).toBeGreaterThanOrEqual(1);
      expect(loose(html)).toEqual([]);
    });
  }
  it('STORY-073 AC3 the details of a result: value, range and "Reported as"', () => {
    const point = { id: 'v1', date: '2026-03-01', status: 'high' as const, verified: true, sourceDeleted: false };
    const html = draw(<PointDetails online onClose={() => {}} panel cards={[{ point: point as never, markerName: 'LDL', valueText: '143', unit: 'mg/dL', lab: null, docDate: null, reported: { text: '3.7', unit: 'mmol/L', printedRange: 'under 2.6 mmol/L' }, rangeText: 'Report range under 100 mg/dL' }]} />);
    expect(boxed(html, 'mg/dL')).toBe(2);
    expect(boxed(html, 'mmol/L')).toBe(2);
    expect(loose(html)).toEqual([]);
  });
});
