// STORY-012 AC-3 (S5-A2): digit grouping in printed results. Western (120,000) and Indian (1,20,000, 12,34,567) groupings are one number, kept as printed;
// a comma anywhere else (5,5, 1,23) is ambiguous or a decimal comma, so no number is guessed from it. Synthetic rows only.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { cells, pageOf } from './helpers/page.ts';

const read = (value: string, unit = '/cumm') => parsePage(pageOf([cells('Total WBC Count', value, unit)]));

describe('STORY-012 AC-3 grouped numbers are one number, kept as printed', () => {
  it.each([['12,34,567', 1234567], ['1,20,000', 120000], ['120,000', 120000], ['1,23,456', 123456], ['8,400', 8400], ['1,20,000.50', 120000.5], ['120,000.5', 120000.5], ['12,34,567.25', 1234567.25]])(
    'STORY-012 AC-3 "%s" is read as %d and printed as printed', (text, n) => {
      const rows = read(text);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ value_text: text, value: n, qualifier: null, unit_text: '/cumm' });
    });

  it('STORY-012 AC-3 a whole line with an Indian grouped value and a decimal point is read the same as separate cells', () => {
    const rows = parsePage(pageOf(['Total WBC Count 1,20,000.50 /cumm 4,000 - 11,000']));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ value_text: '1,20,000.50', value: 120000.5, unit_text: '/cumm', ref_range_text: '4,000 - 11,000', ref_low: 4000, ref_high: 11000 });
  });

  it('STORY-012 AC-3 a qualified grouped number keeps its qualifier', () => {
    const rows = read('>1,20,000');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ value_text: '>1,20,000', qualifier: '>', value: 120000 });
  });
});

describe('STORY-012 AC-3 a comma in the wrong place is never turned into a number', () => {
  it.each([['5,5', [5.5, 55, 5]], ['1,23', [1.23, 123, 1]], ['12,3456', [123456, 12.3456]], ['1,2,3', [123, 1.23]], ['12,34,56', [123456]]])(
    'STORY-012 AC-3 "%s" yields no numeric value', (text, bad) => {
      for (const r of read(text)) {
        expect(r.value).toBeNull();
        expect(bad).not.toContain(r.value);
      }
    });

  it.each(['5,5', '1,23'])('STORY-012 AC-3 "%s" reaches the document result with no number, no chart eligibility, and is not silently dropped as a good value', (text) => {
    const values = extractValues([pageOf([cells('Total WBC Count', text, '/cumm')])]);
    for (const v of values) {
      expect(v.value).toBeNull();
      expect(v.value_normalised).toBeNull();
      expect(v.chart_eligible).toBe(false);
      expect(v.review).toBe(true);
    }
  });

  it('STORY-012 AC-3 a bad comma on one row does not stop the next row being read', () => {
    const rows = parsePage(pageOf([cells('Hemoglobin', '1,23', 'g/dL'), cells('Total WBC Count', '1,20,000', '/cumm')]));
    expect(rows.find((r) => r.value_text === '1,20,000')).toMatchObject({ value: 120000 });
  });
});
