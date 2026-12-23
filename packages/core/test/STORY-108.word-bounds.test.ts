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
