// STORY-108 (clinical, 23 Dec 2026): when the RANGE column goes on to a second line (another band, another sex, pregnancy), the first line alone is not the limit: no bound is stored, so the value is not called High, Low or In range.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { printedStatus } from '../src/insights/index.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const under = (text: string): Row => cells('', '', '', text);
const rows = (...r: Row[]) => parsePage(pageOf(r));
const statusOfRow = (p: ReturnType<typeof rows>[number], value = p.value_text) => printedStatus({ flag: p.flag_printed, valueOriginal: value, refLow: p.ref_low, refHigh: p.ref_high, refText: p.ref_range_text, unit: p.unit_text });

const CASES: [string, string, string, string, string][] = [
  ['HDL Cholesterol', '45', 'mg/dL', 'above 40', 'Female: above 50'],
  ['Total Cholesterol', '210', 'mg/dL', 'below 200', '200 - 239 Borderline high'],
  ['TSH', '3.5', 'uIU/mL', 'below 4.0', 'Pregnancy: below 2.5'],
  ['SGPT', '45', 'U/L', 'up to 40', 'Above 60 years: up to 56'],
  ['HDL Cholesterol', '45', 'mg/dL', '> 40', 'Female: > 50'],
  ['Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0', 'Female: 12.0 - 15.0'],
  ['Haemoglobin', '13.5', 'g/dL', 'Male: 13.0 - 17.0', 'Female: 12.0 - 15.0'],
  ['Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0', '12.0 - 15.0'],
];

describe('STORY-108 a range that goes on to a second line gives no bound', () => {
  it.each(CASES)('STORY-108 %s %s %s "%s" then "%s"', (name, value, unit, range, second) => {
    const out = rows(cells(name, value, unit, range), under(second));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ raw_name: name, ref_low: null, ref_high: null, ref_range_text: `${range}\u2026` });
    expect(statusOfRow(out[0]!)).toBe('no_range');
    expect(statusOfRow(out[0]!, `<${value}`)).toBe('unclear');
  });
  it('STORY-108 the second line may start under the unit column, and a third line changes nothing', () => {
    const page = pageOf([cells('Total Cholesterol', '210', 'mg/dL', 'below 200'), cells('', '', '200 - 239 Borderline high'), under('240 and above High')]);
    expect(parsePage(page)[0]).toMatchObject({ ref_low: null, ref_high: null });
  });
  it('STORY-108 the line under a wrapped test name still counts', () => {
    const page = pageOf([cells('Glucose, Post Prandial', '150', 'mg/dL', 'below 140'), cells('(2 hours after meal)', '', '', '140 - 199 Impaired')]);
    expect(parsePage(page)[0]).toMatchObject({ ref_low: null, ref_high: null });
  });

  it.each([['above 40', 'Female: above 50'], ['> 40', 'Female: > 50']])('STORY-108 a method note under the name does not hide the second band ("%s" then "%s")', (range, second) => {
    const out = rows(cells('HDL Cholesterol', '45', 'mg/dL', range), cells('Method: Direct', '', '', second));
    expect(out[0]).toMatchObject({ ref_range_text: `${range}\u2026`, ref_low: null, ref_high: null });
  });
  it('STORY-108 control: a method note with nothing under the range leaves the limit', () => {
    expect(rows(cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), cells('Method: Direct'))[0]?.ref_low).toBe(40);
  });
  // a second band under the name or value column: caught when the line names a band and a limit and has no result of its own
  it.each(['Female: above 50', 'Male: > 45', 'Pregnancy: below 35', 'Above 60 years: up to 56', 'Borderline 35 - 40', 'High: 60 and above', 'Desirable: > 60'])('STORY-108 "%s" under the name or value column gives no bound', (line) => {
    expect(rows(cells('HDL Cholesterol', '45', 'mg/dL', 'above 40'), line)[0]).toMatchObject({ ref_low: null, ref_high: null });
    expect(rows(cells('HDL Cholesterol', '45', 'mg/dL', 'above 40'), cells('', line))[0]).toMatchObject({ ref_low: null, ref_high: null });
  });
  it.each(['Desirable levels reduce risk', 'Female patient, fasting sample', 'Method: Direct 2 - 8 C', 'Collected 5 - 6 hours after food'])('STORY-108 control: "%s" names no band with a limit, so the limit stays', (line) => {
    expect(rows(cells('HDL Cholesterol', '45', 'mg/dL', 'above 40'), line)[0]?.ref_low).toBe(40);
  });
  it('STORY-108 control: a next result whose name has "High" keeps both limits', () => {
    const out = rows(cells('Total Cholesterol', '182', 'mg/dL', 'below 200'), cells('High Density Lipoprotein', '45', 'mg/dL', '40 - 60'));
    expect(out[0]?.ref_high).toBe(200);
    expect(rows(cells('Total Cholesterol', '182', 'mg/dL', 'below 200'), 'HDL Cholesterol 45 mg/dL 40 - 60')[0]?.ref_high).toBe(200);
  });
  it('STORY-108 control: the next line is another result row, so each limit stays', () => {
    const out = rows(cells('HDL Cholesterol', '45', 'mg/dL', 'above 40'), cells('Total Cholesterol', '210', 'mg/dL', 'below 200'));
    expect(out.map((r) => [r.ref_low, r.ref_high])).toEqual([[40, null], [null, 200]]);
  });
  it.each(['mg/dL', '(mg/dL)', 'H'])('STORY-108 control: "%s" alone under the range finishes the line, and the limits stay', (tail) => {
    expect(rows(cells('Total Cholesterol', '182', 'mg/dL', '125 - 200'), under(tail))[0]).toMatchObject({ ref_low: 125, ref_high: 200 });
  });
  it('STORY-108 control: a range cut in two ("4.0 -" then "5.6") is one row with its printed words, as before', () => {
    const out = rows(cells('HbA1c', '5.2', '%', '4.0 -'), under('5.6'));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ ref_range_text: '4.0 -', ref_low: null, ref_high: null });
  });
  it('STORY-108 control: a note under the name column, or a line far below, leaves the limit', () => {
    expect(rows(cells('Total Cholesterol', '182', 'mg/dL', 'below 200'), 'Method: CHOD-PAP')[0]?.ref_high).toBe(200);
    const page = pageOf([cells('Total Cholesterol', '182', 'mg/dL', 'below 200'), under('Dr. A Sample')]);
    for (const i of page.items) if (i.text === 'Dr. A Sample') i.y += 40;
    expect(parsePage(page)[0]?.ref_high).toBe(200);
  });
});
