// STORY-057, STORY-006 AC9/AC10, STORY-007 AC6 and security S5-A6 R2 (S5-A6): the new fields of create-upload are checked in the function BEFORE any database call, by one pure module.
// Module under test: backend/supabase/functions/_shared/upload-fields.ts (pure: no Deno global, no console, no network, no clock of its own)
//   UPLOAD_KEYS: the exact body keys create-upload accepts: profile_id, size, sha256, source_sha256, mime, doc_type, doc_date, lab_or_hospital, doctor, page_count, removed_page_count, labels, is_handwritten
//   validateUploadFields(body, { today: 'YYYY-MM-DD' (the server clock), maxPages }) ->
//        { ok: true, row: { doc_type?, doc_date?, lab_or_hospital?, doctor?, page_count?, removed_page_count?, labels: string[], is_handwritten: boolean } }
//      | { ok: false, code: 'invalid_doc_type' | 'invalid_doc_date' | 'invalid_lab' | 'invalid_doctor' | 'invalid_page_count' | 'invalid_removed_page_count' | 'invalid_labels' | 'invalid_is_handwritten' }
//   Only the new keys are read; the old five are checked by the function as today. undefined and null mean absent. A refusal is the code and nothing else: no value, no part of a value.
//   Rules: doc_type one of the nine; doc_date a real YYYY-MM-DD from 1900-01-01 to today + 1 day; lab_or_hospital and doctor are NFC-normalised and trimmed strings of 1 to 200 characters (code points), empty after trimming means
//   absent, C0 and C1 controls and U+202A-U+202E and U+2066-U+2069 are refused; page_count an integer 1 to maxPages; removed_page_count an integer 0 to maxPages with page_count + removed_page_count at most maxPages;
//   labels an array of DISTINCT words from the system list, which is exactly ['not_optimised'] (team lead, option B: "handwritten" is derived from is_handwritten and is never a stored label); is_handwritten a boolean.
//   When two fields are wrong the code is the first in this order: doc_type, doc_date, lab_or_hospital, doctor, page_count, removed_page_count, labels, is_handwritten.
// Contract: docs/testing/s5/S5-A6.md. Synthetic strings only.
import { describe, expect, it } from 'vitest';
import { UPLOAD_KEYS, validateUploadFields } from '../_shared/upload-fields.ts';

const TODAY = '2026-12-22';
const MAX = 200;
const v = (body: Record<string, unknown>) => validateUploadFields(body, { today: TODAY, maxPages: MAX });
const code = (body: Record<string, unknown>) => { const r = v(body); return r.ok ? 'ok' : r.code; };
const TYPES = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'];
const LAB = (k: string) => (k === 'doctor' ? 'invalid_doctor' : 'invalid_lab');

describe('STORY-057 R2 the body keys and the empty body', () => {
  it('STORY-057 R2 the accepted keys are exactly the five old ones and the eight new ones', () => {
    expect([...UPLOAD_KEYS].sort()).toEqual(['doc_date', 'doc_type', 'doctor', 'is_handwritten', 'lab_or_hospital', 'labels', 'mime', 'page_count', 'profile_id', 'removed_page_count', 'sha256', 'size', 'source_sha256'].sort());
  });
  it('STORY-057 R2 none of the new fields is needed: the defaults are no labels, not handwritten, and nothing else set', () => {
    expect(v({})).toEqual({ ok: true, row: { labels: [], is_handwritten: false } });
    expect(v({ doc_type: null, doc_date: null, lab_or_hospital: null, doctor: null, page_count: null, removed_page_count: null })).toEqual({ ok: true, row: { labels: [], is_handwritten: false } });
  });
  it('STORY-057 R2 a good full body is read back as it is', () => {
    expect(v({ doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: 'Dr Synthetic', page_count: 3, removed_page_count: 2, labels: ['not_optimised'], is_handwritten: true }))
      .toEqual({ ok: true, row: { doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: 'Dr Synthetic', page_count: 3, removed_page_count: 2, labels: ['not_optimised'], is_handwritten: true } });
  });
});

describe('STORY-057 R2 each rule, on both sides of its boundary', () => {
  it.each(TYPES)('STORY-057 R2 doc_type %s is accepted', (t) => { expect(code({ doc_type: t })).toBe('ok'); });
  it.each(['Lab_report', 'lab report', 'report', '', 5, true, {}, []])('STORY-057 R2 doc_type %j is refused', (t) => { expect(code({ doc_type: t })).toBe('invalid_doc_type'); });
  it.each(['1900-01-01', '2026-06-14', '2026-12-22', '2026-12-23', '2024-02-29'])('STORY-057 R2 doc_date %s is accepted (the first day, a leap day, today, tomorrow)', (d) => { expect(code({ doc_date: d })).toBe('ok'); });
  it.each(['1899-12-31', '2026-12-24', '2027-01-01', '2026-02-30', '2025-02-29', '2026-13-01', '2026-6-14', '14/06/2026', '2026-06-14T00:00:00Z', ' 2026-06-14', '', 20260614, true])('STORY-057 R2 doc_date %j is refused', (d) => {
    expect(code({ doc_date: d })).toBe('invalid_doc_date');
  });
  it('STORY-057 R2 the length of a lab or doctor is 1 to 200 characters after trimming: 200 passes, 201 does not; spaces only is absent', () => {
    for (const k of ['lab_or_hospital', 'doctor'] as const) {
      expect(code({ [k]: 'x'.repeat(200) })).toBe('ok'); expect(code({ [k]: 'x'.repeat(201) })).toBe(LAB(k));
      expect(code({ [k]: `  ${'x'.repeat(200)}  ` })).toBe('ok'); expect(v({ [k]: '    ' })).toEqual({ ok: true, row: { labels: [], is_handwritten: false } });
      expect(code({ [k]: 5 })).toBe(LAB(k)); expect(code({ [k]: ['a'] })).toBe(LAB(k));
    }
  });
  it('STORY-057 R2 a lab or doctor is NFC-normalised and trimmed before it is kept, and the 200 is counted on the normalised text', () => {
    const r = v({ lab_or_hospital: '  Cafe\u0301 Lab  ', doctor: 'e\u0301'.repeat(200) });
    expect(r.ok && r.row.lab_or_hospital).toBe('Caf\u00e9 Lab'); expect(r.ok && r.row.doctor).toBe('\u00e9'.repeat(200));
  });
  it.each(['a\u0000b', 'a\u0007b', 'a\u001fb', 'a\u007fb', 'a\u0085b', 'a\u009fb', 'a\u202ab', 'a\u202eb', 'a\u2066b', 'a\u2069b', 'a\nb', 'a\tb'])('STORY-057 R2 a control or bidirectional character in %j is refused, so a name cannot be shown reversed', (s) => {
    expect(code({ lab_or_hospital: s })).toBe('invalid_lab'); expect(code({ doctor: s })).toBe('invalid_doctor');
  });
  it.each(['Dr. A. Kumar', 'Sree Hospital, Chennai', '\u0b9a\u0bc6\u0ba9\u0bcd\u0ba9\u0bc8', 'Lab \u2013 North', 'a\u2065b'])('STORY-057 R2 ordinary names, other scripts and other punctuation are kept: %j', (s) => { expect(code({ lab_or_hospital: s })).toBe('ok'); });
  it.each([[1, 'ok'], [200, 'ok'], [0, 'invalid_page_count'], [201, 'invalid_page_count'], [1001, 'invalid_page_count'], [-1, 'invalid_page_count'], [1.5, 'invalid_page_count'], ['3', 'invalid_page_count'], [NaN, 'invalid_page_count'], [true, 'invalid_page_count']])('STORY-057 R2 page_count %j is %s', (n, want) => {
    expect(code({ page_count: n })).toBe(want);
  });
  it.each([[0, 'ok'], [1, 'ok'], [200, 'ok'], [-1, 'invalid_removed_page_count'], [1.5, 'invalid_removed_page_count'], ['2', 'invalid_removed_page_count'], [1001, 'invalid_removed_page_count']])('STORY-057 R2 removed_page_count %j is %s', (n, want) => {
    expect(code({ removed_page_count: n })).toBe(want);
  });
  it('STORY-057 R2 the pages kept and the pages removed together are at most the page limit: 150 + 50 passes, 150 + 51 does not; removed alone is bounded too', () => {
    expect(code({ page_count: 150, removed_page_count: 50 })).toBe('ok'); expect(code({ page_count: 150, removed_page_count: 51 })).toBe('invalid_removed_page_count'); expect(code({ page_count: 1, removed_page_count: 200 })).toBe('invalid_removed_page_count');
  });
  it('STORY-057 R2 the labels are the system list only: not_optimised passes; handwritten (derived), a free word, a repeat, another case, the derived words and 21 entries are refused', () => {
    expect(code({ labels: ['not_optimised'] })).toBe('ok'); expect(code({ labels: [] })).toBe('ok');
    for (const l of [['handwritten'], ['free text'], ['not_optimised', 'not_optimised'], ['Not_optimised'], ['source_deleted'], ['unverified_values'], Array.from({ length: 21 }, () => 'not_optimised'), 'not_optimised', [1], [null], {}]) expect(code({ labels: l }), JSON.stringify(l)).toBe('invalid_labels');
  });
  it('STORY-057 R2 is_handwritten is a boolean, and the label never follows it into the labels list', () => {
    expect(code({ is_handwritten: true })).toBe('ok'); expect(code({ is_handwritten: false })).toBe('ok');
    for (const b of ['true', 1, 0, 'yes', [], {}]) expect(code({ is_handwritten: b })).toBe('invalid_is_handwritten');
    expect(v({ is_handwritten: true })).toEqual({ ok: true, row: { labels: [], is_handwritten: true } });
  });
});

describe('STORY-057 R2 a refusal carries a fixed code and no value', () => {
  const FIELD: Record<string, [string, unknown]> = {
    doc_type: ['invalid_doc_type', 'CANARY-doc_type'], doc_date: ['invalid_doc_date', 'CANARY-doc_date'], lab_or_hospital: ['invalid_lab', 'CANARY-lab\u202e'], doctor: ['invalid_doctor', 'CANARY-doctor\u0000'],
    page_count: ['invalid_page_count', 'CANARY-page_count'], removed_page_count: ['invalid_removed_page_count', 'CANARY-removed'], labels: ['invalid_labels', ['CANARY-labels']], is_handwritten: ['invalid_is_handwritten', 'CANARY-handwritten'],
  };
  it.each(Object.entries(FIELD))('STORY-057 R2 a canary in %s is refused with a fixed code, and the answer holds no part of it', (key, [want, canary]) => {
    const r = v({ [key]: canary }); expect(r).toEqual({ ok: false, code: want }); expect(JSON.stringify(r)).not.toMatch(/CANARY/i); expect(Object.keys(r)).toEqual(['ok', 'code']);
  });
  it('STORY-057 R2 the code is the first failing field in the fixed order, whichever key the object lists first', () => {
    expect(v({ doctor: 'bad\u0000', doc_type: 'nope' })).toEqual({ ok: false, code: 'invalid_doc_type' }); expect(v({ doc_type: 'nope', doctor: 'bad\u0000' })).toEqual({ ok: false, code: 'invalid_doc_type' });
  });
  it('STORY-057 R2 nothing is printed, whatever the input', () => {
    const seen: unknown[] = []; const old = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
    for (const k of Object.keys(old) as (keyof typeof old)[]) (console as unknown as Record<string, unknown>)[k] = (...a: unknown[]) => { seen.push(a); };
    try { v({ lab_or_hospital: 'CANARY\u202e', doc_date: 'CANARY' }); v({ labels: ['CANARY'] }); } finally { Object.assign(console, old); }
    expect(seen).toEqual([]);
  });
});
