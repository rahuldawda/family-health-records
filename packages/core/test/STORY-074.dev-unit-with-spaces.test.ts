// STORY-074 (clinical, 23 Dec 2026): a range in words or with a sign that ends in the row's own unit is read as that limit even when the unit has spaces in it.
import { describe, expect, it } from 'vitest';
import { outOfRange, parseValueRow, printedStatus } from '../src/insights/index.ts';

const judge = (valueOriginal: string, refText: string, unit: string | null, side: 'high' | 'low' = 'high') =>
  printedStatus({ flag: null, valueOriginal, refLow: side === 'low' ? 11000 : null, refHigh: side === 'high' ? 11000 : null, refText, unit });

describe('STORY-074 a unit with spaces does not soften a strict limit', () => {
  it.each(['Below 11000 cells/cu mm', 'less than 11000 cells / cu mm', '< 11000 cells/cu mm'])('STORY-074 "%s": 11000 is High, 10999 In range', (range) => {
    expect(judge('11000', range, 'cells/cu mm')).toBe('high');
    expect(judge('10999', range, 'cells/cu mm')).toBe('in_range');
  });
  // the dictionary's "/cumm" and "million/cumm" as reports print them, spaced
  it.each([['/ cu mm', 'less than 11000 / cu mm'], ['/ cu mm', 'Less than 11000/cu mm'], ['million/cu mm', 'below 11000 million/cu mm'], ['/cu mm', 'up to 11000 /cu mm'], ['mm in 1st hour', 'below 11000 mm in 1st hour']])('STORY-074 unit "%s", range "%s": 11000 is judged by the words', (unit, range) => {
    expect(judge('11000', range, unit, 'high')).toBe(range.startsWith('up to') ? 'in_range' : 'high');
  });
  it('STORY-074 a lower limit, and the unit matched whatever its spacing and case', () => {
    expect(judge('11000', 'Above 11000 Cells/Cu MM', 'cells/cu mm', 'low')).toBe('low');
    expect(judge('11000', 'More than 11000 cells/cumm', 'cells/cu mm', 'low')).toBe('low');
  });
  it('STORY-074 a signed result is judged against such a range', () => {
    expect(judge('<11000', 'Below 11000 cells/cu mm', 'cells/cu mm')).toBe('in_range');
    expect(judge('>=11000', 'Below 11000 cells/cu mm', 'cells/cu mm')).toBe('high');
  });
  it('STORY-074 control: other words after the number are not the row\'s unit', () => {
    expect(judge('11000', 'Below 11000 for adults', 'cells/cu mm')).toBe('in_range');
    expect(judge('<11000', 'Below 11000 cells/cu mm fasting', 'cells/cu mm')).toBe('unclear');
  });
  it('STORY-074 the report list counts it from the stored row', () => {
    const row = parseValueRow({ document_id: 'd', verification_status: 'confirmed', flag: null, value_original: '11000', unit_original: 'cells/cu mm', ref_low: null, ref_high: 11000, ref_range_text: 'Below 11000 cells/cu mm' })!;
    expect(outOfRange(row)).toBe('high');
  });
});
