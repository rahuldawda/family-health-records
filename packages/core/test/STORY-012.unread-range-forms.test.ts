// STORY-012, STORY-013, STORY-108: two more printed forms are read as limits, a range that ends in the row's own unit and "Upto N". Everything else stays unread. Synthetic.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { parsePage } from '../src/extraction/parse.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const parsed = (rows: Row[]) => parsePage(pageOf(rows));
const row = (name: string, value: string, unit: string, range: string) => parsed([cells(name, value, unit, range)])[0]!;
const extracted = (rows: Row[]) => extractValues([pageOf(rows)], { source: 'digital' });
const value = (name: string, v: string, unit: string, range: string) => extracted([cells(name, v, unit, range)])[0]!;

describe('STORY-012 a range that ends in the row\'s own unit gives limits', () => {
  it.each([
    ['Haemoglobin', '13.2', 'g/dL', '13 - 17 g/dL', 13, 17],
    ['Haemoglobin', '13.2', 'g/dL', '13.0-17.0 g/dl', 13, 17],
    ['Haemoglobin', '13.2', 'g/dL', '13 to 17 g / dL', 13, 17],
    ['Total Cholesterol', '182', 'mg/dL', '< 200 mg/dL', null, 200],
    ['Total Cholesterol', '182', 'mg/dL', '<=200 MG/DL', null, 200],
    ['HDL Cholesterol', '48', 'mg/dL', '> 40 mg/dL', 40, null],
    ['Platelet Count', '2.5', 'lakhs/cumm', '1.5 - 4.1 lakhs/cumm', 1.5, 4.1],
    ['HbA1c', '6.1', '%', '4.0 - 5.6 %', 4, 5.6],
  ])('STORY-012 %s %s %s beside "%s"', (name, v, unit, range, low, high) => {
    expect(row(name, v, unit, range)).toMatchObject({ unit_text: unit, ref_range_text: range, ref_low: low, ref_high: high, range_scale_mismatch: false });
  });
  it('STORY-012 a row printed as one line reads the same', () => {
    expect(parsed(['Haemoglobin 13.2 g/dL 13 - 17 g/dL'])[0]).toMatchObject({ unit_text: 'g/dL', ref_low: 13, ref_high: 17 });
  });
  it('STORY-012 a printed "*" beside a value outside such a range is read as with a bare range', () => {
    expect(parsed([cells('Haemoglobin', '11', 'g/dL', '13 - 17 g/dL', '*')])[0]).toMatchObject({ flag_printed: 'L' });
  });
});

describe('STORY-012 "Upto" as one word reads as "Up to"', () => {
  it.each(['Upto 100', 'upto 100', 'UPTO 100', 'Upto 100 mg/dL'])('STORY-012 "%s" is an upper limit', (range) => {
    expect(row('Total Cholesterol', '82', 'mg/dL', range)).toMatchObject({ ref_range_text: range, ref_low: null, ref_high: 100 });
  });
});

describe('STORY-012 "upto 200" reads as "up to 200"', () => {
  it('STORY-012 it is an upper limit of 200', () => {
    expect(row('Total Cholesterol', '182', 'mg/dL', 'upto 200')).toMatchObject({ ref_range_text: 'upto 200', ref_low: null, ref_high: 200 });
  });
});

describe('STORY-012 traps: everything else stays unread, with the printed words kept', () => {
  it.each([
    // another unit than the value's
    '< 200 mmol/L', '150 - 200 mmol/L', '< 200 g/dL', '< 200 mg', 'Upto 100 mmol/L',
    // no space before the unit (not one of the forms)
    '< 200mg/dL', '150 - 200mg/dL', 'Upto100', 'Upto100 mg/dL',
    // words around the range
    '150 - 200 mg/dL (adults)', '150 - 200 (adults)', '< 200 mg/dL fasting', 'Desirable < 200 mg/dL', 'Desirable: <200', '< 200 mg/dL Desirable', 'Male: 130 - 170 mg/dL', '130 - 170 mg/dL Male', 'Upto 100 years: 200',
    // two bands, a unit on each number, other words
    '< 150 mg/dL / > 499 mg/dL', '150 mg/dL - 200 mg/dL', '< 200 mg/dL < 5.2 mmol/L', 'Uptil 100', 'Up-to 100', 'Upto 1,50,000', 'Upto 100 mg/dL.',
    // reversed: not a limit, and the printed words are not dropped
    '200 - 150 mg/dL',
  ])('STORY-012 "%s" on a mg/dL row gives no limit', (range) => {
    expect(row('Total Cholesterol', '182', 'mg/dL', range)).toMatchObject({ ref_range_text: range, ref_low: null, ref_high: null, range_reversed: false });
  });
  it.each(['150 - 200 mg/dL', '< 200 mg/dL', 'Upto 100 mg/dL'])('STORY-012 a row with no unit of its own takes no limit from "%s"', (range) => {
    const r = parsed([cells('Total Cholesterol', '182', '', range)])[0];
    expect([r?.ref_low ?? null, r?.ref_high ?? null]).toEqual([null, null]);
  });
  // rows the parser keeps with no unit at all, so that a unit on the range has nothing to agree with
  it.each([['A/G Ratio', '1.4'], ['Urine pH', '6.0'], ['Cholesterol/HDL Ratio', '4.2']])('STORY-012 %s %s with no unit takes no limit from "3 - 5 mg/dL"', (name, v) => {
    expect(row(name, v, '', '3 - 5 mg/dL')).toMatchObject({ unit_text: null, ref_range_text: '3 - 5 mg/dL', ref_low: null, ref_high: null });
  });
  it('STORY-012 a second band under a range with its unit still leaves both unread', () => {
    const r = parsed([cells('Haemoglobin', '13.2', 'g/dL', '13 - 17 g/dL'), cells('', '', '', 'Female: 12 - 15 g/dL')])[0];
    expect(r).toMatchObject({ ref_low: null, ref_high: null, range_continues: true });
  });
});

describe('STORY-108 the range-scale guard applies to the newly read ranges', () => {
  it.each([
    ['Platelet Count', '2.5', 'lakhs/cumm', '150000 - 410000 lakhs/cumm'],
    ['Platelet Count', '250000', '/cumm', '1.5 - 4.1 /cumm'],
    ['LDL Cholesterol', '3.7', 'mmol/L', '< 100 mmol/L'],
    ['LDL Cholesterol', '3.7', 'mmol/L', 'Upto 100'],
    ['LDL Cholesterol', '3.7', 'mmol/L', 'Upto 100 mmol/L'],
  ])('STORY-108 %s %s %s beside "%s": no limit', (name, v, unit, range) => {
    expect(row(name, v, unit, range)).toMatchObject({ ref_range_text: range, ref_low: null, ref_high: null, range_scale_mismatch: true });
  });
});

describe('STORY-013 the newly read ranges do not add automatic acceptance', () => {
  it('STORY-013 control: the same value beside a bare range is accepted on its own', () => {
    expect(value('Total Cholesterol', '182', 'mg/dL', '150 - 200')).toMatchObject({ verification_status: 'auto_accepted', hold: null });
  });
  it.each(['150 - 200 mg/dL', '< 200 mg/dL'])('STORY-013 "%s" waits: no golden row measures a range with its unit', (range) => {
    expect(value('Total Cholesterol', '182', 'mg/dL', range)).toMatchObject({ verification_status: 'pending', hold: 'range_with_unit', ref_high: 200 });
  });
  it.each(['Upto 200', 'Upto 200 mg/dL'])('STORY-013 "%s" waits as "up to 200" does', (range) => {
    expect(value('Total Cholesterol', '182', 'mg/dL', range)).toMatchObject({ verification_status: 'pending', hold: 'range_in_words', ref_high: 200 });
  });
  it('STORY-013 a value on a strict limit with its unit waits for that reason', () => {
    expect(value('Total Cholesterol', '200', 'mg/dL', '< 200 mg/dL')).toMatchObject({ verification_status: 'pending', hold: 'on_strict_limit' });
  });
});
