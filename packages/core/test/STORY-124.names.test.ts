// STORY-124: a printed label made only of names of ONE test (with a laboratory's short code in front, the abbreviation in brackets behind, and neutral words) gives that test. Asked over every entry of
// the dictionary, so it also holds when the dictionary grows. Names only, no values.
import { describe, expect, it } from 'vitest';
import { matchMarker } from '../src/extraction/matching.ts';
import { printedRow } from '../src/review/printed-row.ts';
import { entries } from './helpers/dictionary.ts';

const unitOf = (e: (typeof entries)[number]): string | null => e.accepted_units[0]!.unit || null;
const m = (name: string, unit: string | null, specimen: string | null = null) => matchMarker(name, { section: '', unit, specimen, reportNames: [] });
const own = entries.map((e) => ({ e, unit: unitOf(e), names: [...new Set([e.name, ...e.synonyms])].filter((n) => m(n, unitOf(e)).marker_code === e.code) })).filter((x) => x.names.length > 0);

describe('STORY-124 labels as laboratories print them', () => {
  it.each([
    ['CREA CREATININE - (CREA)', 'mg/dL', 'CREAT'], ['THY THYROID STIMULATING HORMONE - (THY)', 'uIU/mL', 'TSH'], ['HBA1C GLYCATED HEMOGLOBIN - (HBA1C)', '%', 'HBA1C'], ['HbA1c (Glycated Hemoglobin)', '%', 'HBA1C'],
    ['VIT B12', 'pg/ml', 'VITB12'], ['Fasting Blood Sugar', 'mg/dl', 'GLU_FASTING'], ['S. Uric Acid', 'mg/dl', 'URIC_ACID'],
  ])('STORY-124 "%s" %s is %s', (label, unit, code) => { expect(m(label, unit).marker_code).toBe(code); });

  it('STORY-124 "chol" is read as cholesterol, and a wrong letter in any word is only ever suggested', () => {
    expect(m('Total Chol / HDL Ratio', '')).toMatchObject({ marker_code: 'CHOL_HDL_RATIO', review: false });
    for (const [label, unit] of [['Total Iron Binding Capacty', 'ug/dL'], ['Transferrin Saturetion', '%'], ['Mean Corpusculer Volume', 'fL'], ['Ceruloplasmen', 'mg/dL']] as const) expect(m(label, unit), label).toMatchObject({ marker_code: null, review: true });
  });

  it('STORY-124 a word left over, of another test or of another sample, gives no test', () => {
    expect(m('URINE CREATININE - (CREA)', 'mg/dL').marker_code).not.toBe('CREAT');
    for (const [label, unit] of [['HDL CHOLESTEROL - (LDL)', 'mg/dL'], ['CREATININE - (UREA)', 'mg/dL'], ['FREE THYROXINE - (T4)', 'ug/dL'], ['CREATININE ZINC', 'mg/dL']] as const) {
      const r = m(label, unit);
      expect(r.marker_code === null || r.review, `${label}: ${r.marker_code}`).toBe(true);
    }
  });
});

describe('STORY-124 no label gives another test, over the whole dictionary', () => {
  it('STORY-124 the name with a code in front and an abbreviation behind is the same test or none', () => {
    const wrong: string[] = []; let right = 0, asked = 0;
    for (const { e, unit, names } of own) for (const name of names) {
      const short = e.abbreviations[0] ?? e.code.split('_')[0]!;
      for (const label of [`${short} ${name} - (${short})`, `${name} (${short})`, `${name} - Serum`, `${name} level`]) {
        const r = m(label, unit, 'Serum'); asked++;
        if (r.marker_code === e.code) right++; else if (r.marker_code !== null && !r.review) wrong.push(`${label} [${unit}] -> ${r.marker_code}, want ${e.code}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(right / asked).toBeGreaterThan(0.6);
  }, 120_000);

  it('STORY-124 the names of two tests side by side never give one of them for sure', () => {
    const wrong: string[] = [];
    const joined = new Set(entries.flatMap((e) => [e.name, ...e.synonyms, ...e.abbreviations, ...e.misspellings]).map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, '')));
    own.forEach((a, i) => { for (const step of [1, 7, 31, 83]) {
      const b = own[(i + step) % own.length]!;
      const label = `${a.names[0]} ${b.names[0]}`;
      if (a.e.code === b.e.code || joined.has(label.toLowerCase().replace(/[^a-z0-9]/g, ''))) continue;
      const r = m(label, a.unit);
      if (r.marker_code !== null && !r.review) wrong.push(`${label} -> ${r.marker_code}`);
    } });
    expect(wrong).toEqual([]);
  }, 120_000);
});

describe('STORY-124 what the person gets of a row with no test', () => {
  const stored = { markerCode: null, valueOriginal: '12.4', unitOriginal: 'mg/dL', refRangeText: '8.0 - 20.0' } as const;
  it('STORY-124 its name, value, unit and range as printed', () => {
    expect(printedRow({ ...stored, rawText: 'EXAMPLE PROTEIN X - (EPX) 12.4 mg/dL 8.0 - 20.0' })).toEqual({ name: 'EXAMPLE PROTEIN X - (EPX)', value: '12.4', unit: 'mg/dL', range: '8.0 - 20.0', markerCode: null });
  });
  it('STORY-124 the test its name points to, as a suggestion', () => {
    expect(printedRow({ ...stored, rawText: 'CREA CREATININE - (CREA) 0.9 mg/dL 0.7 - 1.3', valueOriginal: '0.9', refRangeText: '0.7 - 1.3' })).toMatchObject({ name: 'CREA CREATININE - (CREA)', markerCode: 'CREAT' });
  });
  it('STORY-124 digits in the name are not taken for the value, and a line that does not show its name gives none', () => {
    expect(printedRow({ ...stored, rawText: 'TEST 12 OF 12 12 mg/dL 8.0 - 20.0', valueOriginal: '12' }).name).toBe('TEST 12 OF 12');
    expect(printedRow({ ...stored, rawText: '12.4 mg/dL' }).name).toBeNull();
    expect(printedRow({ ...stored, rawText: '' }).name).toBeNull();
  });
});
