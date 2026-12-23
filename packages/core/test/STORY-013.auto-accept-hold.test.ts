// STORY-013 (O1 round 2, clinical rule accepted by the team lead 22 Dec 2026): a value is NEVER auto-accepted, whatever its confidence, when the dictionary's own flags say it needs a person:
// a. tier lookalike, a context rule with `review`, or an `ambiguous_label` rule; b. unit missing or not accepted; c. an inequality sign; d. unverified facts. Synthetic rows only.
import { describe, expect, it } from 'vitest';
import { holdReason } from '../src/extraction/auto-accept-gate.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { routeValue, type Thresholds } from '../src/extraction/route.ts';
import { markerDictionary } from '../src/markers/index.ts';
import { cells, pageOf } from './helpers/page.ts';

const open: Thresholds = { version: 'test', autoAccept: { digital: 0, 'embedded-ocr': null, ocr: null } }; // a floor of 0: only the holds and gates decide
const one = (row: ReturnType<typeof cells>) => extractValues([pageOf([row])], { thresholds: open, source: 'digital' })[0]!;
const clean = { marker_code: 'CHOL_TOTAL', unit_recognised: true, value_text: '212' };

describe('STORY-013 the control: a clean marker with a unit is auto-accepted at a floor of 0, so each hold below is the hold and nothing else', () => {
  it('STORY-013 total cholesterol 212 mg/dL, nothing held', () => {
    expect(holdReason(clean)).toBeNull();
    expect(one(cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'))).toMatchObject({ verification_status: 'auto_accepted', hold: null });
  });
});

describe('STORY-013 hold a: lookalike, review context, ambiguous label', () => {
  it('STORY-013 every lookalike-tier entry is held', () => {
    const codes = markerDictionary.entries.filter((e) => e.tier === 'lookalike').map((e) => e.code);
    expect(codes.length).toBeGreaterThan(5);
    for (const marker_code of codes) expect(holdReason({ ...clean, marker_code }), marker_code).toBe('lookalike');
  });
  it('STORY-013 a lookalike row read from a page is pending at a floor of 0 with confidence not the reason', () => {
    const v = one(cells('Non-HDL Cholesterol', '130', 'mg/dL', '< 130'));
    expect(v).toMatchObject({ marker_code: 'NON_HDL_C', verification_status: 'pending', chart_eligible: false, hold: 'lookalike' });
  });
  it('STORY-013 the target of a context rule with `review` set (random glucose) is held', () => {
    const rules = (markerDictionary.context_rules as { target: string; review?: boolean }[]).filter((r) => r.review === true);
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(['review_context', 'lookalike'], r.target).toContain(holdReason({ ...clean, marker_code: r.target })); // GLU_RANDOM is also tier lookalike, which is checked first
  });
  it('STORY-013 an entry with an ambiguous_label rule (vitamin D, D2 or D3) is held', () => {
    const codes = markerDictionary.entries.filter((e) => (e.context_rules as { type?: string }[]).some((r) => r.type === 'ambiguous_label')).map((e) => e.code);
    expect(codes).toContain('VITD_25OH');
    for (const marker_code of codes) expect(holdReason({ ...clean, marker_code }), marker_code).toBe('ambiguous_label');
  });
});

describe('STORY-013 hold b: unit missing or not accepted', () => {
  it.each([['missing', cells('Total Cholesterol', '212', undefined, '< 200')], ['not in accepted_units', cells('Total Cholesterol', '212', 'furlongs', '< 200')]])('STORY-013 a unit that is %s is pending whatever the floor', (_w, row) => {
    expect(one(row)).toMatchObject({ marker_code: 'CHOL_TOTAL', verification_status: 'pending', chart_eligible: false });
  });
  it('STORY-013 the gate itself: unit_recognised false is held', () => {
    expect(holdReason({ ...clean, unit_recognised: false })).toBe('unit');
  });
});

describe('STORY-013 hold c: an inequality sign', () => {
  it.each(['<5', '< 5', '>200', '> 200', '<=5', '>=5', '\u2264 5', '\u2265 5'])('STORY-013 the printed value "%s" is held', (value_text) => {
    expect(holdReason({ ...clean, value_text })).toBe('inequality');
  });
  it('STORY-013 a value printed "<200" with a unit is pending at a floor of 0', () => {
    expect(one(cells('Total Cholesterol', '<200', 'mg/dL'))).toMatchObject({ verification_status: 'pending', chart_eligible: false });
  });
});

describe('STORY-013 hold d (narrowed, docs/clinical/auto-accept-hold-d.md): only the row that used an unverified fact is held', () => {
  const h = (marker_code: string, label: string, unit_text: string | null, value_text = '5') => holdReason({ marker_code, unit_recognised: true, value_text, label, unit_text });
  it.each([['HDL_C', 'Good Cholesterol'], ['LDL_C', 'Bad Cholesterol'], ['WBC', 'TLC'], ['WBC', 't.l.c.'], ['NEUT_PCT', 'Polymorphs'], ['NEUT_PCT', 'DLC-N']])('STORY-013 an unverified label (%s printed as "%s") is held', (code, label) => {
    expect(h(code, label, null)).toBe('unverified_label');
  });
  it.each([['TG', 'Triglycerides', 'mg/dL'], ['HDL_C', 'HDL Cholesterol', 'mg/dL'], ['LDL_C', 'LDL Cholesterol', 'mg/dL'], ['WBC', 'Total WBC Count', '/cumm'], ['NEUT_PCT', 'Neutrophils', '%'], ['HGB', 'Hemoglobin', 'g%'], ['PLT', 'Platelet Count', 'lakhs/cumm'], ['AST', 'S.G.O.T.', 'U/L'], ['CREAT', 'Creatinine', 'mg/dL'], ['HBA1C', 'HbA1c', '%']])('STORY-013 %s printed as "%s" in %s is not held: a frequency or usage claim does not hold', (code, label, unit) => {
    expect(h(code, label, unit)).toBeNull();
  });
  it('STORY-013 with no printed label given, the markers with an unverified label are held as a whole (HDL_C, LDL_C, WBC, NEUT_PCT), and others are not', () => {
    for (const marker_code of ['HDL_C', 'LDL_C', 'WBC', 'NEUT_PCT']) expect(holdReason({ ...clean, marker_code }), marker_code).toBe('unverified_label');
    expect(holdReason({ ...clean, marker_code: 'HGB' })).toBeNull();
    expect(holdReason({ ...clean, marker_code: 'TG' })).toBeNull();
  });
  it('STORY-108 the holds on the UREA entry and on the label TGL are lifted; BUN stays held', () => {
    expect(h('UREA', 'Blood Urea', 'mg/dL')).toBeNull();
    expect(h('TG', 'TGL', 'mg/dL')).toBeNull();
    expect(h('BUN', 'BUN', 'mg/dL')).toBe('lookalike');
  });
  it.each(['T3_TOTAL', 'URINE_PROTEIN'])('STORY-013 %s is held as a whole entry', (code) => {
    expect(h(code, 'any label', 'mg/dL')).toBe('unverified_entry');
  });
  it('STORY-013 uric acid is held in a converted unit and not in mg/dL; FT3 in pmol/L and not in pg/mL; TSH in mIU/mL and not in uIU/mL', () => {
    expect(h('URIC_ACID', 'Uric Acid', 'mmol/L')).toBe('unverified_unit');
    expect(h('URIC_ACID', 'Uric Acid', 'umol/L')).toBe('unverified_unit');
    expect(h('URIC_ACID', 'Uric Acid', 'mg/dL')).toBeNull();
    expect(h('FT3', 'Free T3', 'pmol/L')).toBe('unverified_unit');
    expect(h('FT3', 'Free T3', 'pg/mL')).toBeNull();
    expect(h('TSH', 'TSH', 'mIU/mL')).toBe('unverified_unit');
    expect(h('TSH', 'TSH', 'uIU/mL')).toBeNull();
    expect(h('TSH', 'TSH', '\u00b5IU/mL')).toBeNull();
  });
  it('STORY-013 post-prandial glucose is held when the label states a timing other than 2 hours, and not for 2 hours or no timing', () => {
    for (const label of ['Glucose PP 1 hr', 'Post Prandial Glucose (90 min)', 'PPBS 1.5 hours']) expect(h('GLU_PP', label, 'mg/dL'), label).toBe('timing');
    for (const label of ['Glucose PP 2 hr', 'Post Prandial Glucose (120 min)', 'PPBS', 'Glucose Post Prandial']) expect(h('GLU_PP', label, 'mg/dL'), label).toBeNull();
  });
  it('STORY-013 read from a page: a TLC row is pending at a floor of 0; TGL, and the markers under their cited names, are accepted', () => {
    expect(one(cells('TGL', '150', 'mg/dL', '< 150'))).toMatchObject({ marker_code: 'TG', verification_status: 'auto_accepted', hold: null });
    expect(one(cells('TLC', '7500', '/cumm'))).toMatchObject({ marker_code: 'WBC', verification_status: 'pending', hold: 'unverified_label' });
    expect(one(cells('Triglycerides', '150', 'mg/dL', '< 150'))).toMatchObject({ marker_code: 'TG', verification_status: 'auto_accepted', hold: null });
    expect(one(cells('Total WBC Count', '7500', '/cumm'))).toMatchObject({ marker_code: 'WBC', verification_status: 'auto_accepted', hold: null });
  });
});

describe('STORY-013 a fuzzy match is never auto-accepted', () => {
  it('STORY-013 the matcher gives a fuzzy suggestion no marker code, so the value cannot be accepted, and the gate also holds a suggestion that carries one', () => {
    const v = one(cells('Totl Cholestrl Level', '212', 'mg/dL', '< 200'));
    expect(v.verification_status).toBe('pending');
    expect(holdReason({ ...clean, match: { review: false, suggestion: 'CHOL_TOTAL' } })).toBe('fuzzy');
    expect(holdReason({ ...clean, match: { review: true, suggestion: null } })).toBe('match_review');
  });
});

describe('STORY-013 the hold beats the score and an unknown marker is held', () => {
  it('STORY-013 routing: a perfect score with a hold is pending; with no hold it is accepted; the gate holds a marker that is not in the dictionary', () => {
    const base = { origin: 'parser', source: 'digital', confidence: 1, marker_code: 'CHOL_TOTAL', unit_recognised: true, hold: null } as const;
    expect(routeValue({ ...base, hold: 'inequality' }, open).verification_status).toBe('pending');
    expect(routeValue({ ...base, hold: null }, open).verification_status).toBe('auto_accepted');
    expect(holdReason({ ...clean, marker_code: 'NOT_A_MARKER' })).not.toBeNull();
    expect(holdReason({ ...clean, marker_code: null })).not.toBeNull();
  });
});
