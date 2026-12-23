// STORY-108, clinical ruling (23 Dec 2026): a printed range that is only "below N", "less than N", "up to N", "above N" or "more than N" gives a one-sided bound. The printed text is kept as it is.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { cells, pageOf } from './helpers/page.ts';

const row = (range: string) => parsePage(pageOf([cells('Total Cholesterol', '182', 'mg/dL', range)]))[0]!;

describe('STORY-108 a range printed in words gives a one-sided bound', () => {
  it.each(['below 200', 'less than 200', 'up to 200', 'Below 200', 'UP TO 200'])('STORY-108 "%s" is an upper bound', (range) => {
    expect(row(range)).toMatchObject({ ref_range_text: range, ref_low: null, ref_high: 200 });
  });
  it.each(['above 40', 'more than 40', 'Above 40.5'])('STORY-108 "%s" is a lower bound', (range) => {
    expect(row(range)).toMatchObject({ ref_range_text: range, ref_low: Number(range.split(' ').pop()), ref_high: null });
  });
  it.each(['Desirable below 200', 'below 200 desirable', 'below 1,50,000', 'upto 200', 'below', 'up to 5 years: 200', 'less than or equal to 200'])('STORY-108 control: "%s" gives no bound', (range) => {
    expect(row(range)).toMatchObject({ ref_low: null, ref_high: null });
  });
});

describe('STORY-108 a range in words may end in the row\'s own unit', () => {
  it.each(['Below 100 mg/dL', 'below 100 mg/dl', 'Less than 100 MG/DL', 'up to 100 mg / dL'])('STORY-108 "%s" on a mg/dL row is an upper bound', (range) => {
    expect(row(range)).toMatchObject({ ref_range_text: range, ref_low: null, ref_high: 100 });
  });
  it('STORY-108 "Above 40 mg/dL" is a lower bound', () => {
    expect(row('Above 40 mg/dL')).toMatchObject({ ref_low: 40, ref_high: null });
  });
  it.each(['Below 100 mmol/L', 'Below 100 mg/dL fasting', 'Below 100 mg/dL or 5.5 mmol/L', 'Below 100 mg', 'Below 100 g/dL', 'Below 100 mg/dL.', 'Below 1,00 mg/dL', 'Below mg/dL'])('STORY-108 control: "%s" on a mg/dL row gives no bound', (range) => {
    expect(row(range)).toMatchObject({ ref_low: null, ref_high: null });
  });
  it('STORY-108 control: a row with no unit of its own takes no bound from "below 100 mg/dL"', () => {
    const r = parsePage(pageOf([cells('Total Cholesterol', '182', 'below 100 mg/dL')]))[0];
    expect(r?.ref_high ?? null).toBeNull();
  });
});
