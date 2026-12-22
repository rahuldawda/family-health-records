// STORY-014 AC-8 and AC-2 (S5-A11): what a typed change (VR-3) or a typed row (VR-4) must satisfy before it is sent, and the exact body each answer sends. Plan: docs/testing/s5/S5-A11.md ("STORY-014 AC-4 and AC-8");
// writes: docs/design/contracts/S5-A11.md section 8; columns the server grants: backend/supabase/migrations/20261222050000_slice5_edit_confirm.sql. Security: docs/security/S5-A11-plan.md section 3 (SEC-A11-04).
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/review/answer.ts
//   unitsFor(markerCode: string): string[]                         the units the dictionary lists for the marker (the choices of the unit control), in the dictionary's spelling
//   validateChange({ markerCode, value, unit }): { ok: true; value_normalised: number; unit_normalised: string; unit: string } | { ok: false; messageKey: 'review.change.number' | 'review.change.unitMismatch' }
//     `unit` in the ok answer is the unit as the dictionary spells it (parseUnit). A refusal carries a message KEY only: no text, no value, no marker name.
//   answerPatch(kind, input): the body of the one PATCH an answer sends (columns only; the id is in the URL)
//     'matches'    -> { verification_status: 'confirmed' }
//     'notResult'  -> { verification_status: 'rejected' }
//     'change'     input { markerCode, value, unit }                   -> { value_original, unit_original, value_normalised, unit_normalised, verification_status: 'confirmed' }
//     'unreadable' input { markerCode, value, unit } (marker chosen)   -> the same as 'change' plus marker_code
//   It throws (a fixed message, no value in it) if the input is not valid: the screens call validateChange first.
import { describe, expect, it } from 'vitest';
import { getMarker, markerCodes, normaliseValue } from '../src/index.ts';
import { answerPatch, unitsFor, validateChange } from '../src/review/answer.ts';

const LDL = 'LDL_C';
const KEYS = (o: object) => Object.keys(o).sort();

describe('STORY-014 AC-8 a unit that does not fit the test is refused with a message key', () => {
  it('STORY-014 AC-8 LDL in mg/dL and mmol/L is valid (units from the dictionary entry); kg for LDL is refused with the key review.change.unitMismatch', () => {
    expect(validateChange({ markerCode: LDL, value: '142', unit: 'mg/dL' }).ok).toBe(true);
    expect(validateChange({ markerCode: LDL, value: '3.7', unit: 'mmol/L' }).ok).toBe(true);
    expect(validateChange({ markerCode: LDL, value: '142', unit: 'kg' })).toEqual({ ok: false, messageKey: 'review.change.unitMismatch' });
    expect(validateChange({ markerCode: LDL, value: '142', unit: '' })).toEqual({ ok: false, messageKey: 'review.change.unitMismatch' });
    expect(validateChange({ markerCode: LDL, value: '142', unit: '%' })).toEqual({ ok: false, messageKey: 'review.change.unitMismatch' });
  });
  it('STORY-014 AC-8 a unit spelled with a different case, with spaces or with the micro sign folds as the dictionary does, and the answer carries the dictionary spelling', () => {
    const a = validateChange({ markerCode: LDL, value: '142', unit: 'MG/DL' });
    expect(a).toMatchObject({ ok: true, unit: 'mg/dL', unit_normalised: 'mg/dL' });
    expect(validateChange({ markerCode: LDL, value: '3.7', unit: 'mmol / l' })).toMatchObject({ ok: true, unit: 'mmol/L' });
    // creatinine lists both the ASCII and the micro-sign spelling of micromoles per litre
    expect(validateChange({ markerCode: 'CREAT', value: '80', unit: '\u03bcmol/L' }).ok).toBe(true);
    expect(validateChange({ markerCode: 'CREAT', value: '80', unit: 'umol/L' }).ok).toBe(true);
  });
  it('STORY-014 AC-8 every unit the control offers for every marker is accepted for that marker, and none of those units is accepted for a marker that does not list it', () => {
    for (const code of markerCodes()) {
      const units = unitsFor(code);
      const listed = (getMarker(code) as unknown as { accepted_units: Array<{ unit: string }> }).accepted_units.map((u) => u.unit);
      expect(units, code).toEqual(listed);
      expect(units.length, code).toBeGreaterThan(0);
      for (const unit of units) {
        // a value the dictionary can normalise (not a formula-only unit with no number): 5 is a plain number for every entry
        const r = validateChange({ markerCode: code, value: '5', unit });
        expect(r.ok === true || (r.ok === false && r.messageKey !== 'review.change.unitMismatch'), `${code} ${unit}`).toBe(true);
      }
    }
    expect(validateChange({ markerCode: 'HBA1C', value: '5', unit: 'mg/dL' })).toEqual({ ok: false, messageKey: 'review.change.unitMismatch' });
  });
  it('STORY-014 AC-8 the refusal carries a message key and no text, value or marker name', () => {
    const r = validateChange({ markerCode: LDL, value: '987.65', unit: 'kg' });
    expect(r.ok).toBe(false);
    expect(KEYS(r)).toEqual(['messageKey', 'ok']);
    const s = JSON.stringify(r);
    expect(s).not.toMatch(/987|LDL|cholesterol|kg/i);
    expect((r as { messageKey: string }).messageKey).toMatch(/^review\.change\.[a-zA-Z]+$/);
  });
  it('STORY-014 AC-8 VR-4 (the marker is chosen by the person): the allowed units follow the chosen marker; changing the marker after a unit was chosen re-validates', () => {
    expect(unitsFor('HBA1C')).toContain('%');
    expect(unitsFor(LDL)).not.toContain('%');
    expect(validateChange({ markerCode: 'HBA1C', value: '6.1', unit: '%' }).ok).toBe(true);
    // the person picked % for HbA1c, then changed the test to LDL: the same unit now fails
    expect(validateChange({ markerCode: LDL, value: '6.1', unit: '%' })).toEqual({ ok: false, messageKey: 'review.change.unitMismatch' });
    expect(unitsFor('NOT_A_MARKER')).toEqual([]);
    expect(validateChange({ markerCode: 'NOT_A_MARKER', value: '5', unit: 'mg/dL' }).ok).toBe(false);
  });
});

describe('STORY-014 AC-2 the typed value is a plain number, normalised from the dictionary', () => {
  it("STORY-014 AC-2 '182' is accepted and normalised exactly as the extraction would (value_normalised and unit_normalised from normaliseValue, nothing typed here)", () => {
    const want = normaliseValue({ markerCode: LDL, value: '182', unit: 'mg/dL' });
    expect(validateChange({ markerCode: LDL, value: '182', unit: 'mg/dL' })).toEqual({ ok: true, value_normalised: want.value_normalised, unit_normalised: want.unit_normalised, unit: 'mg/dL' });
    const mmol = normaliseValue({ markerCode: LDL, value: '4.7', unit: 'mmol/L' });
    const r = validateChange({ markerCode: LDL, value: '4.7', unit: 'mmol/L' });
    expect(r).toMatchObject({ ok: true, value_normalised: mmol.value_normalised, unit_normalised: mmol.unit_normalised });
    expect(mmol.unit_normalised).toBe('mg/dL');
  });
  it("STORY-014 AC-2 '1,82', '182 ', ' 182', 'abc', '', '1e999', '1e3', '--1', '1.2.3' are refused with review.change.number", () => {
    for (const value of ['1,82', '182 ', ' 182', 'abc', '', '   ', '1e999', '1e3', '--1', '1.2.3', 'NaN', 'Infinity', '12a', '\u0661\u0662']) {
      expect(validateChange({ markerCode: LDL, value, unit: 'mg/dL' }), JSON.stringify(value)).toEqual({ ok: false, messageKey: 'review.change.number' });
    }
  });
  it('STORY-014 AC-2 the server bound: below 1e15 and at most six decimals, and the length limit of value_original (100): beyond them the client refuses first', () => {
    expect(validateChange({ markerCode: LDL, value: '0.123456', unit: 'mg/dL' }).ok).toBe(true);
    expect(validateChange({ markerCode: LDL, value: '0.1234567', unit: 'mg/dL' })).toEqual({ ok: false, messageKey: 'review.change.number' });
    expect(validateChange({ markerCode: LDL, value: '999999999999999', unit: 'mg/dL' }).ok).toBe(true);
    expect(validateChange({ markerCode: LDL, value: '1000000000000000', unit: 'mg/dL' })).toEqual({ ok: false, messageKey: 'review.change.number' });
    expect(validateChange({ markerCode: LDL, value: '9'.repeat(101), unit: 'mg/dL' })).toEqual({ ok: false, messageKey: 'review.change.number' });
    expect(validateChange({ markerCode: LDL, value: `0.${'1'.repeat(150)}`, unit: 'mg/dL' })).toEqual({ ok: false, messageKey: 'review.change.number' });
  });
  it('STORY-014 AC-2 control and direction characters are not a number (they would be removed as typed; here they are refused if they arrive)', () => {
    for (const value of ['1\u202e82', '18\u200b2', '182\u0000', '1\n82']) expect(validateChange({ markerCode: LDL, value, unit: 'mg/dL' }).ok, JSON.stringify(value)).toBe(false);
  });
  it('STORY-014 AC-2 when both are wrong the number is reported first (one message at a time, the field the person sees first)', () => {
    expect(validateChange({ markerCode: LDL, value: 'abc', unit: 'kg' })).toEqual({ ok: false, messageKey: 'review.change.number' });
  });
});

describe('STORY-014 AC-2 and SEC-A11-04 each answer sends exactly its columns', () => {
  const change = { markerCode: LDL, value: '182', unit: 'mg/dL' };
  it("STORY-014 AC-2 answerPatch('change') has exactly value_original, unit_original, value_normalised, unit_normalised and verification_status 'confirmed'", () => {
    const p = answerPatch('change', change);
    const n = normaliseValue({ markerCode: LDL, value: '182', unit: 'mg/dL' });
    expect(p).toEqual({ value_original: '182', unit_original: 'mg/dL', value_normalised: n.value_normalised, unit_normalised: n.unit_normalised, verification_status: 'confirmed' });
    expect(KEYS(p)).toEqual(['unit_normalised', 'unit_original', 'value_normalised', 'value_original', 'verification_status']);
  });
  it('STORY-014 AC-2 the unit_original sent is the dictionary spelling of what the person chose; the value_original is what they typed', () => {
    const p = answerPatch('change', { markerCode: LDL, value: '4.7', unit: 'MMOL/L' }) as Record<string, unknown>;
    expect(p.unit_original).toBe('mmol/L');
    expect(p.value_original).toBe('4.7');
    expect(p.unit_normalised).toBe('mg/dL');
  });
  it("STORY-014 AC-2 never raw_text, origin, confidence, bbox, page_no, verified_by, verified_at, ref_*, document_id, profile_id, source_deleted or flag in any body", () => {
    const banned = ['raw_text', 'origin', 'confidence', 'bbox', 'page_no', 'verified_by', 'verified_at', 'ref_low', 'ref_high', 'ref_range_text', 'document_id', 'profile_id', 'source_deleted', 'flag', 'taken_on', 'source_summary', 'id'];
    const bodies = [answerPatch('matches'), answerPatch('notResult'), answerPatch('change', change), answerPatch('unreadable', { markerCode: LDL, value: '142', unit: 'mg/dL' })];
    for (const b of bodies) for (const k of banned) expect(Object.keys(b), k).not.toContain(k);
  });
  it("STORY-014 AC-2 answerPatch('unreadable') is the change body plus marker_code; STORY-014 AC-2 'matches' has verification_status only; STORY-014 AC-3 'notResult' has 'rejected' only and no value columns", () => {
    const u = answerPatch('unreadable', { markerCode: 'HBA1C', value: '6.1', unit: '%' });
    expect(KEYS(u)).toEqual(['marker_code', 'unit_normalised', 'unit_original', 'value_normalised', 'value_original', 'verification_status']);
    expect(u).toMatchObject({ marker_code: 'HBA1C', verification_status: 'confirmed', value_original: '6.1', unit_original: '%' });
    expect(answerPatch('matches')).toEqual({ verification_status: 'confirmed' });
    expect(answerPatch('notResult')).toEqual({ verification_status: 'rejected' });
  });
  it("STORY-014 AC-2 no answer ever sends 'pending' or 'auto_accepted' (the server refuses a move back, so no client may try)", () => {
    const all = [answerPatch('matches'), answerPatch('notResult'), answerPatch('change', change), answerPatch('unreadable', change)];
    for (const b of all) expect(['confirmed', 'rejected']).toContain((b as { verification_status: string }).verification_status);
  });
  it('STORY-014 AC-8 answerPatch refuses an invalid change with a fixed message that holds no value, and sends nothing to build', () => {
    let msg = '';
    try { answerPatch('change', { markerCode: LDL, value: '987.65', unit: 'kg' }); } catch (e) { msg = (e as Error).message; }
    expect(msg).not.toBe('');
    expect(msg).not.toMatch(/987|kg|LDL/i);
    expect(() => answerPatch('unreadable', { markerCode: '', value: '5', unit: 'mg/dL' })).toThrow();
  });
});
