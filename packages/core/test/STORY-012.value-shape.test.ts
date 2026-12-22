// STORY-012 AC-2 and the edge cases (S5-A2): every extracted value carries the same fields; a page that cannot be read yields nothing and the others continue; nothing is logged.
// Module under test: packages/core/src/extraction/extract.ts:
//   extractValues(pages, { thresholds?, source? }) -> ExtractedValue[]        parseDocument(pages, opts) -> { values, unreadable: number[] }
//   ExtractedValue = { raw_text, raw_name, marker_code | null, value_original, value | null, qualifier | null, unit_original | null, value_normalised | null, unit_normalised | null,
//                      ref_range_text | null, ref_low | null, ref_high | null, flag 'H' | 'L' | null, confidence [0,1], page, bbox, value_bbox, panel | null,
//                      source, origin, verification_status, chart_eligible, review, loinc | null }
// Contract: docs/testing/s5/S5-A2.md.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractValues, parseDocument } from '../src/extraction/extract.ts';
import { cells, pageOf } from './helpers/page.ts';

afterEach(() => vi.restoreAllMocks());
const page = pageOf([
  cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), cells('Triglycerides', '5.2', 'mmol/L', '< 1.7'), cells('HDL Cholesterol', '42', 'mg/dL', '> 40'), cells('TSH', '<0.01', 'uIU/mL'),
  cells('Urine sugar', 'Nil'), cells('Quantum Flux Level', '12', 'mg/dL', '1 - 5'), cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'),
], { page: 2 });
const isBox = (b: unknown) => Array.isArray(b) && b.length === 4 && b.every((n) => typeof n === 'number' && n >= 0 && n <= 1) && b[0] + b[2] <= 1.0001 && b[1] + b[3] <= 1.0001;

describe('STORY-012 AC-2 the shape of every value', () => {
  const values = extractValues([page], { source: 'digital' });

  it('STORY-012 AC-2 one value per lab row, in reading order', () => {
    expect(values.map((v) => v.raw_name)).toEqual(['Total Cholesterol', 'Triglycerides', 'HDL Cholesterol', 'TSH', 'Urine sugar', 'Quantum Flux Level', 'Hemoglobin']);
  });

  it('STORY-012 AC-2 each value carries raw text, marker code or null, original value and unit, normalised value and unit, printed range or null, flag, confidence, page and box', () => {
    for (const v of values) {
      expect(typeof v.raw_text, v.raw_name).toBe('string'); expect(v.raw_text.length).toBeGreaterThan(0);
      expect(v.marker_code === null || typeof v.marker_code === 'string').toBe(true);
      expect(typeof v.value_original).toBe('string');
      expect(v.unit_original === null || typeof v.unit_original === 'string').toBe(true);
      expect(v.value_normalised === null || Number.isFinite(v.value_normalised)).toBe(true);
      expect(v.unit_normalised === null || typeof v.unit_normalised === 'string').toBe(true);
      expect(v.ref_range_text === null || typeof v.ref_range_text === 'string').toBe(true);
      expect([null, 'H', 'L']).toContain(v.flag);
      expect(typeof v.confidence).toBe('number'); expect(v.confidence >= 0 && v.confidence <= 1).toBe(true);
      expect(v.page).toBe(2);
      expect(isBox(v.bbox), `${v.raw_name} bbox ${JSON.stringify(v.bbox)}`).toBe(true);
      expect(isBox(v.value_bbox), `${v.raw_name} value_bbox`).toBe(true);
      expect(['digital']).toContain(v.source);
      expect(v.origin).toBe('parser');
      expect(['auto_accepted', 'pending']).toContain(v.verification_status);
    }
  });

  it('STORY-012 AC-2 the original is as printed and the normalised value is added: 5.2 mmol/L of triglycerides is kept and also given in mg/dL', () => {
    const tg = values.find((v) => v.marker_code === 'TG')!;
    expect(tg).toMatchObject({ value_original: '5.2', unit_original: 'mmol/L', unit_normalised: 'mg/dL', loinc: '2571-8' });
    expect(tg.value_normalised).toBeCloseTo(5.2 * 88.5, 6);
  });

  it('STORY-012 AC-2 an unmatched row has marker_code null and no normalised value, but keeps what was printed', () => {
    const q = values.find((v) => v.raw_name === 'Quantum Flux Level')!;
    expect(q).toMatchObject({ marker_code: null, value_original: '12', unit_original: 'mg/dL', ref_range_text: '1 - 5', value_normalised: null, unit_normalised: null, loinc: null });
  });

  it('STORY-012 AC-2 a text result has no normalised value and no zero: "Nil" stays "Nil"', () => {
    const n = values.find((v) => v.raw_name === 'Urine sugar')!;
    expect(n).toMatchObject({ value_original: 'Nil', value: null, value_normalised: null, marker_code: 'URINE_GLUCOSE' });
  });

  it('STORY-012 AC-2 a printed range is carried as printed, or null when none was printed', () => {
    expect(values.find((v) => v.marker_code === 'CHOL_TOTAL')).toMatchObject({ ref_range_text: '< 200', ref_low: null, ref_high: 200, flag: 'H' });
    expect(values.find((v) => v.marker_code === 'TSH')).toMatchObject({ ref_range_text: null, ref_low: null, ref_high: null, flag: null, qualifier: '<' });
  });

  it('STORY-012 AC-2 the page number of each value is the page it was read from, over several pages', () => {
    const out = extractValues([pageOf([cells('TSH', '2.1', 'uIU/mL')], { page: 1 }), pageOf([cells('Hemoglobin', '13.2', 'g/dL')], { page: 2 }), pageOf([cells('Triglycerides', '168', 'mg/dL')], { page: 3 })]);
    expect(out.map((v) => [v.marker_code, v.page])).toEqual([['TSH', 1], ['HGB', 2], ['TG', 3]]);
  });

  it('STORY-012 AC-2 the same page gives the same values every time', () => {
    expect(extractValues([page], { source: 'digital' })).toEqual(values);
  });
});

describe('STORY-012 edge cases', () => {
  it('STORY-012 edge: a document with no lab rows (a bill) gives zero values and no error', () => {
    const bill = pageOf([], { header: false, title: 'Tax Invoice', before: [['Consultation fee', 'Rs 500'], ['Total', 'Rs 500'], ['Paid by cash']] });
    expect(extractValues([bill])).toEqual([]);
    expect(parseDocument([bill])).toEqual({ values: [], unreadable: [] });
    expect(extractValues([])).toEqual([]);
  });

  it('STORY-012 edge: a page that cannot be read yields no values and is listed, and the other pages continue (a null page, a page whose items are not a list, a page with a bad box)', () => {
    const good1 = pageOf([cells('TSH', '2.1', 'uIU/mL')], { page: 1 });
    const good4 = pageOf([cells('Hemoglobin', '13.2', 'g/dL')], { page: 4 });
    const broken = { page: 2, width: 595, height: 842, items: null } as never;
    const bad = { page: 3, width: 595, height: 842, items: [{ text: 'TSH', x: Number.NaN, y: Number.NaN, w: 1, h: 1 }, { text: '2.1', x: 1, y: 1, w: 1, h: 1 }] } as never;
    const r = parseDocument([good1, broken, bad, good4]);
    expect(r.values.map((v) => v.marker_code)).toEqual(['TSH', 'HGB']);
    expect(r.unreadable).toContain(2);
    expect(r.unreadable).not.toContain(1);
    expect(r.unreadable).not.toContain(4);
    expect(() => parseDocument([null as never, undefined as never])).not.toThrow();
  });

  it('STORY-012 edge / STORY-096: extraction logs nothing that holds a value, a name or a row: console stays silent, or every line is an event code with allowed fields', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    extractValues([page]);
    parseDocument([page, null as never]);
    const lines = spies.flatMap((s) => s.mock.calls.map((c) => String(c[0])));
    for (const secret of ['Total Cholesterol', 'Triglycerides', 'Quantum Flux', 'Hemoglobin', '212', '5.2', '13.2', 'mg/dL', 'Nil', 'TSH']) for (const l of lines) expect(l, secret).not.toContain(secret);
    for (const l of lines) { const j = JSON.parse(l) as Record<string, unknown>; expect(typeof j.event).toBe('string'); for (const k of Object.keys(j)) expect(['event', 'appVersion', 'count', 'durationMs', 'errorCode']).toContain(k); }
  });

  it('STORY-012 edge: values never mutate the input pages', () => {
    const p = pageOf([cells('TSH', '2.1', 'uIU/mL')]);
    const copy = JSON.stringify(p);
    extractValues([p]);
    expect(JSON.stringify(p)).toBe(copy);
  });
});
