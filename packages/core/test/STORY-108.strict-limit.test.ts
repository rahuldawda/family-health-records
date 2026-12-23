// STORY-108 (security SV1, 23 Dec 2026): a value printed exactly on a strict limit, with no printed flag, is held. Synthetic values only, floor 0, so only the hold decides.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import type { Thresholds } from '../src/extraction/route.ts';
import { cells, pageOf } from './helpers/page.ts';

const open: Thresholds = { version: 'test', autoAccept: { digital: 0, 'embedded-ocr': null, ocr: null } };
const one = (name: string, value: string, range: string, flag?: string) => extractValues([pageOf([cells(name, value, 'mg/dL', range, flag)])], { thresholds: open, source: 'digital' })[0]!;

describe('STORY-108 a value on a strict limit', () => {
  it.each([['Total Cholesterol', '200', 'below 200'], ['Total Cholesterol', '200', '< 200'], ['Total Cholesterol', '200', 'less than 200'], ['HDL Cholesterol', '40', '> 40'], ['HDL Cholesterol', '40', 'above 40'], ['HDL Cholesterol', '40', 'more than 40']])('STORY-108 %s %s with "%s" and no flag is held', (name, value, range) => {
    expect(one(name, value, range)).toMatchObject({ verification_status: 'pending', hold: 'on_strict_limit' });
  });
  it.each([['199', 'below 200'], ['199', '< 200'], ['200', 'up to 200'], ['200', '<= 200'], ['200', '125 - 200']])('STORY-108 control: %s with "%s" is not held by this rule', (value, range) => {
    expect(one('Total Cholesterol', value, range).hold).not.toBe('on_strict_limit');
  });
});

describe('STORY-108 a range that goes on to a second line', () => {
  it('STORY-108 the row is held whatever the score (floor 0) and has no bound', () => {
    const v = extractValues([pageOf([cells('HDL Cholesterol', '48', 'mg/dL', '> 40'), cells('', '', '', 'Female: > 50')])], { thresholds: open, source: 'digital' })[0]!;
    expect(v).toMatchObject({ verification_status: 'pending', hold: 'range_second_line', ref_low: null, ref_high: null });
  });
});

describe('STORY-108 a range in words', () => {
  it.each([['182', 'below 200'], ['182', 'Less than 200'], ['182', 'up to 200']])('STORY-108 %s with "%s" waits whatever the score (floor 0)', (value, range) => {
    expect(one('Total Cholesterol', value, range)).toMatchObject({ verification_status: 'pending', hold: 'range_in_words', ref_high: 200 });
  });
});
