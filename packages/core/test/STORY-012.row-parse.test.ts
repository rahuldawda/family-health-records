// STORY-012 AC-3, AC-4, AC-7 (S5-A2): rows of a text layer become structured rows, kept as printed. Module under test: packages/core/src/extraction/parse.ts,
//   parsePage(text: PositionedText) -> ParsedRow[]   (items are cells in points, origin top-left; see helpers/page.ts)
//   ParsedRow = { raw_text, raw_name, marker_code | null, value_text, value | null, qualifier | null, unit_text | null, ref_range_text | null, ref_low | null, ref_high | null,
//                 flag_printed: 'H' | 'L' | null, page, bbox, value_bbox, panel | null }   boxes are [x, y, w, h] fractions of the page, origin top-left
// Contract: docs/testing/s5/S5-A2.md. Synthetic rows only.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

// the story's four rows, printed three ways: one cell per field; the whole line as one item; value and unit in one cell
const ROWS: { name: string; separate: Row; line: string; combined: Row; want: Record<string, unknown> }[] = [
  { name: 'HbA1c 6.8 % 4.0-5.6 H', separate: cells('HbA1c', '6.8', '%', '4.0-5.6', 'H'), line: 'HbA1c 6.8 % 4.0-5.6 H', combined: { cells: ['HbA1c', '6.8 %', '', '4.0-5.6'], flag: 'H' },
    want: { marker_code: 'HBA1C', raw_name: 'HbA1c', value_text: '6.8', value: 6.8, qualifier: null, unit_text: '%', ref_range_text: '4.0-5.6', ref_low: 4, ref_high: 5.6, flag_printed: 'H' } },
  { name: 'Hemoglobin 13.2 g/dL 13.0 - 17.0', separate: cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'), line: 'Hemoglobin 13.2 g/dL 13.0 - 17.0', combined: { cells: ['Hemoglobin', '13.2 g/dL', '', '13.0 - 17.0'] },
    want: { marker_code: 'HGB', raw_name: 'Hemoglobin', value_text: '13.2', value: 13.2, qualifier: null, unit_text: 'g/dL', ref_range_text: '13.0 - 17.0', ref_low: 13, ref_high: 17, flag_printed: null } },
  { name: 'TSH <0.01 uIU/mL', separate: cells('TSH', '<0.01', 'uIU/mL'), line: 'TSH <0.01 uIU/mL', combined: { cells: ['TSH', '<0.01 uIU/mL', '', ''] },
    want: { marker_code: 'TSH', raw_name: 'TSH', value_text: '<0.01', value: 0.01, qualifier: '<', unit_text: 'uIU/mL', ref_range_text: null, ref_low: null, ref_high: null, flag_printed: null } },
  { name: 'Urine sugar Nil', separate: cells('Urine sugar', 'Nil'), line: 'Urine sugar Nil', combined: { cells: ['Urine sugar', 'Nil', '', ''] },
    want: { marker_code: 'URINE_GLUCOSE', raw_name: 'Urine sugar', value_text: 'Nil', value: null, qualifier: null, unit_text: null, ref_range_text: null, ref_low: null, ref_high: null, flag_printed: null } },
];
const only = (rows: ReturnType<typeof parsePage>) => { expect(rows).toHaveLength(1); return rows[0]!; };

describe('STORY-012 AC-3 numeric, qualified and text results are kept as printed', () => {
  for (const r of ROWS) {
    it.each([['one cell per field', () => pageOf([r.separate])], ['the whole line as one item', () => pageOf([r.line])], ['value and unit in one cell', () => pageOf([r.combined])]] as const)(
      `STORY-012 AC-3 "${r.name}" (%s)`, (_how, make) => {
        expect(only(parsePage(make()))).toMatchObject(r.want);
      });
  }

  it('STORY-012 AC-3 a "<" result keeps its qualifier in the printed text and as a qualifier; the number is the digits after it', () => {
    const row = only(parsePage(pageOf([cells('TSH', '<0.01', 'uIU/mL')])));
    expect(row.value_text).toBe('<0.01');
    expect(row.qualifier).toBe('<');
    expect(row.value).toBe(0.01);
  });

  it.each([['>1000', '>', 1000], ['<=5', '<=', 5], ['>=0.5', '>=', 0.5]])('STORY-012 AC-3 "%s" keeps its qualifier "%s"', (text, q, n) => {
    const row = only(parsePage(pageOf([cells('TSH', text, 'uIU/mL')])));
    expect(row).toMatchObject({ value_text: text, qualifier: q, value: n });
  });

  it('STORY-012 AC-3 "Nil" is stored as text: value_text "Nil", value null, never 0', () => {
    for (const make of [() => pageOf([cells('Urine sugar', 'Nil')]), () => pageOf(['Urine sugar Nil'])]) {
      const row = only(parsePage(make()));
      expect(row.value_text).toBe('Nil');
      expect(row.value).toBeNull();
      expect(row.value).not.toBe(0);
    }
  });

  it('STORY-012 AC-3 other qualitative results ("Trace", "Positive", "1+") are text too, and the printed spelling is kept', () => {
    for (const v of ['Trace', 'Positive', '1+']) {
      const row = only(parsePage(pageOf([cells('Urine protein', v)])));
      expect(row.value_text, v).toBe(v);
      expect(row.value, v).toBeNull();
    }
  });

  it('STORY-012 AC-3 Indian lakh grouping is read as one number and printed as printed', () => {
    const row = only(parsePage(pageOf([cells('Total WBC Count', '8,400', '/cumm'), ])));
    expect(row.value_text).toBe('8,400');
    expect(row.value).toBe(8400);
    const lakh = only(parsePage(pageOf([cells('Total WBC Count', '1,23,456', '/cumm')])));
    expect(lakh.value_text).toBe('1,23,456');
    expect(lakh.value).toBe(123456);
  });

  it('STORY-012 AC-3 a printed flag is kept as printed ("H", "L") and none is made up: a value outside its range with no flag printed has flag_printed null', () => {
    expect(only(parsePage(pageOf([cells('LDL Cholesterol', '136', 'mg/dL', '< 100', 'H')]))).flag_printed).toBe('H');
    expect(only(parsePage(pageOf([cells('Hemoglobin', '11.0', 'g/dL', '13.0 - 17.0', 'L')]))).flag_printed).toBe('L');
    expect(only(parsePage(pageOf([cells('Hemoglobin', '11.0', 'g/dL', '13.0 - 17.0')]))).flag_printed).toBeNull();
  });

  it('STORY-012 AC-3 the printed range is kept verbatim, with its own spacing, and parsed into bounds where it can be', () => {
    const rows = parsePage(pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), cells('HDL Cholesterol', '42', 'mg/dL', '> 40'), cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0')]));
    expect(rows.map((r) => [r.ref_range_text, r.ref_low, r.ref_high])).toEqual([['< 200', null, 200], ['> 40', 40, null], ['13.0 - 17.0', 13, 17]]);
  });

  it('STORY-012 AC-3 the row is described by its raw text, its page and its place: raw_text holds the printed cells, page is the page number, boxes are fractions of the page', () => {
    const page = pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H')], { page: 3 });
    const row = only(parsePage(page));
    expect(row.page).toBe(3);
    for (const part of ['Total Cholesterol', '212', 'mg/dL', '< 200']) expect(row.raw_text).toContain(part);
    for (const b of [row.bbox, row.value_bbox]) { expect(b).toHaveLength(4); for (const n of b) expect(n).toBeGreaterThanOrEqual(0); expect(b[0] + b[2]).toBeLessThanOrEqual(1.0001); expect(b[1] + b[3]).toBeLessThanOrEqual(1.0001); }
    expect(row.value_bbox[0]).toBeGreaterThanOrEqual(row.bbox[0] - 1e-6);
    expect(row.value_bbox[0] + row.value_bbox[2]).toBeLessThanOrEqual(row.bbox[0] + row.bbox[2] + 1e-6);
    expect(row.value_bbox[2] * row.value_bbox[3], 'the value box is the value, not the whole row').toBeLessThan(row.bbox[2] * row.bbox[3]);
  });

  it('STORY-012 AC-3 each row has its own place: a lower row has a lower box', () => {
    const rows = parsePage(pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200'), cells('Triglycerides', '168', 'mg/dL', '< 150')]));
    expect(rows).toHaveLength(2);
    expect(rows[1]!.bbox[1]).toBeGreaterThan(rows[0]!.bbox[1]);
  });

  it('STORY-012 AC-3 the section a row sits under is its panel, and decides bare names: "Glucose" under URINE ROUTINE is the urine glucose', () => {
    const page = pageOf([cells('Glucose', 'Nil')], { before: [['URINE ROUTINE']] });
    expect(only(parsePage(page))).toMatchObject({ marker_code: 'URINE_GLUCOSE', panel: 'URINE ROUTINE' });
    const blood = pageOf([cells('Glucose', '92', 'mg/dL', '70 - 100')], { before: [['FASTING BLOOD SUGAR']] });
    expect(only(parsePage(blood)).marker_code).toBe('GLU_FASTING');
  });
});

describe('STORY-012 AC-4 no printed range, no range', () => {
  it('STORY-012 AC-4 a row with no printed range has ref_range_text, ref_low and ref_high null, in every layout, and a range is never supplied by the app', () => {
    for (const make of [() => pageOf([cells('TSH', '2.1', 'uIU/mL')]), () => pageOf(['TSH 2.1 uIU/mL']), () => pageOf([{ cells: ['TSH', '2.1 uIU/mL', '', ''] }])]) {
      expect(only(parsePage(make()))).toMatchObject({ ref_range_text: null, ref_low: null, ref_high: null });
    }
    expect(only(parsePage(pageOf([cells('Total Cholesterol', '212', 'mg/dL')])))).toMatchObject({ ref_range_text: null, ref_low: null, ref_high: null });
  });

  it('STORY-012 AC-4 a range that cannot be read as bounds is kept as text and its bounds are null (never guessed)', () => {
    const row = only(parsePage(pageOf([cells('Total Cholesterol', '212', 'mg/dL', 'Desirable: <200 Borderline: 200-239')])));
    expect(row.ref_range_text).toBe('Desirable: <200 Borderline: 200-239');
    expect([row.ref_low, row.ref_high]).toEqual([null, null]);
  });
});

describe('STORY-012 AC-7 a name that is not in the dictionary is kept, unmatched', () => {
  it('STORY-012 AC-7 a row with an unknown name, a value, a unit and a range is kept with marker_code null and everything else as printed', () => {
    const row = only(parsePage(pageOf([cells('Quantum Flux Level', '12', 'mg/dL', '1 - 5')])));
    expect(row).toMatchObject({ marker_code: null, raw_name: 'Quantum Flux Level', value_text: '12', unit_text: 'mg/dL', ref_range_text: '1 - 5', ref_low: 1, ref_high: 5 });
  });

  it('STORY-012 AC-7 a misspelling the dictionary does not list is not guessed: the row is kept with marker_code null', () => {
    expect(only(parsePage(pageOf([cells('Triglycrides', '168', 'mg/dL', '< 150')]))).marker_code).toBeNull();
  });
});

describe('STORY-012 rows that are not lab rows are rejected (DOCUMENT_PIPELINE 6.6: a value row needs a marker or a unit with a range)', () => {
  it('STORY-012 look-alikes (age, phone, report number, dates, pin code) are not values', () => {
    const page = pageOf([], { header: false, before: [['Age / Sex:', '45 Y / Male'], ['Phone', '000-000-0000'], ['Report ID:', 'EX-01-0001'], ['Sample Date:', '14-03-2026'], ['Pin', '560001'], ['Page 1 of 3']] });
    expect(parsePage(page)).toEqual([]);
  });

  it('STORY-012 edge: a page with prose and no lab rows (a bill, a letter) gives no rows and no error', () => {
    const page = pageOf([], { header: false, title: 'Consultation Note', before: [['Patient has no complaints.'], ['Advised rest and fluids for 3 days.'], ['Consultation fee', 'Rs 500']] });
    expect(() => parsePage(page)).not.toThrow();
    expect(parsePage(page).filter((r) => r.marker_code !== null)).toEqual([]);
  });

  it('STORY-012 edge: an empty page, a page with only whitespace items and a page with no items give no rows', () => {
    expect(parsePage({ page: 1, width: 595, height: 842, items: [] })).toEqual([]);
    expect(parsePage({ page: 1, width: 595, height: 842, items: [{ text: '  ', x: 1, y: 1, w: 1, h: 1 }] })).toEqual([]);
  });

  it('STORY-012 edge: the input page is not changed', () => {
    const page = pageOf([cells('TSH', '<0.01', 'uIU/mL')]);
    const copy = JSON.stringify(page);
    parsePage(page);
    expect(JSON.stringify(page)).toBe(copy);
  });
});
