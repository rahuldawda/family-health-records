// STORY-114 (design review of 113/114): a result in words ("Nil") is corrected to a word or a number, and a number to a word. The words accepted are the parser's own text values. Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { afterCorrection, checkCorrection, createCorrection, startFields, wordForm, type Content, type CorrectionValue } from '../src/index.ts';

const nil: Content = { markerCode: 'URINE_PROTEIN', value: 'Nil', unit: '' };
const check = (now: Content, typed: Partial<ReturnType<typeof startFields>>) => checkCorrection(now, { ...startFields(now), ...typed });
const body = (value: string, unit = '', marker: string | null = 'URINE_PROTEIN') => ({ p_value_original: value, p_unit_original: unit, p_value_normalised: null, p_unit_normalised: null, p_marker_code: marker });

describe('STORY-114 a result in words is corrected to another', () => {
  it('STORY-114 the field starts with the word', () => {
    expect(startFields(nil)).toEqual({ markerCode: 'URINE_PROTEIN', value: 'Nil', unit: null });
  });
  it.each(['Trace', 'negative', 'Absent', '1+', '++', 'Occasional', 'Few', '2-4'])('STORY-114 "Nil" to "%s": no number to draw, no unit asked for', (word) => {
    expect(check(nil, { value: ` ${word} ` })).toEqual({ ok: true, body: body(word) });
  });
  it('STORY-114 a test the dictionary does not know stays unknown', () => {
    expect(check({ ...nil, markerCode: null }, { value: 'Trace' })).toEqual({ ok: true, body: body('Trace', '', null) });
  });
  it('STORY-114 the printed unit is kept', () => {
    expect(check({ markerCode: 'URINE_PUS_CELLS', value: '2-4', unit: '/HPF' }, { value: '4-6' })).toEqual({ ok: true, body: body('4-6', '/HPF', 'URINE_PUS_CELLS') });
  });
  it.each(['', 'maybe', 'Nil Nil', '1,5', 'x'.repeat(101)])('STORY-114 "%s" is neither a number nor a word: nothing is sent', (typed) => {
    expect(check(nil, { value: typed })).toEqual({ ok: false, issue: 'word' });
  });
  it('STORY-114 the same word is "Nothing was changed"', () => {
    expect(check(nil, {})).toEqual({ ok: false, issue: 'nothing' });
  });

  const numberBody = (value: string, unit: string, plain: number | null, normalised: string | null, marker = 'URINE_PROTEIN') => ({ p_value_original: value, p_unit_original: unit, p_value_normalised: plain, p_unit_normalised: normalised, p_marker_code: marker });
  it('STORY-114 "Nil" to a number: a unit that fits the test is asked for, as for any number', () => {
    expect(check(nil, { value: '0.5' })).toEqual({ ok: false, issue: 'unit' });
    expect(check(nil, { value: '0.5', unit: 'mg/dL' })).toEqual({ ok: true, body: numberBody('0.5', 'mg/dL', 0.5, 'mg/dL') });
  });
  it('STORY-114 "Nil" to a number on a test the dictionary does not know: the test is asked for', () => {
    expect(check({ ...nil, markerCode: null }, { value: '0.5' })).toEqual({ ok: false, issue: 'test' });
  });
  it('STORY-114 "Nil" to a signed number: the sign is chosen, and there is no number to draw', () => {
    expect(check(nil, { value: '<5', unit: 'mg/dL' })).toEqual({ ok: false, issue: 'numberOnly' });
    expect(check(nil, { value: '5', sign: '<', unit: 'mg/dL' })).toEqual({ ok: true, body: numberBody('<5', 'mg/dL', null, null) });
  });
  it('STORY-114 a count range to a number keeps the printed unit', () => {
    expect(check({ markerCode: 'URINE_PUS_CELLS', value: '2-4', unit: '/HPF' }, { value: '2.4' })).toEqual({ ok: true, body: numberBody('2.4', '/HPF', 2.4, expect.any(String) as never, 'URINE_PUS_CELLS') });
  });
  it.each([['URINE_PROTEIN', 'mg/dL'], ['LDL_C', 'mg/dL']])('STORY-114 a number read as "0" (%s) to "Nil": no number to draw, the printed unit kept', (markerCode, unit) => {
    expect(check({ markerCode, value: '0', unit }, { value: 'Nil' })).toEqual({ ok: true, body: body('Nil', unit, markerCode) });
  });
  it('STORY-114 a signed number to a word: the sign is not put before the word', () => {
    const now = { markerCode: 'URINE_PROTEIN', value: '<5', unit: 'mg/dL' };
    expect(check(now, { value: 'Trace' })).toEqual({ ok: true, body: body('Trace', 'mg/dL') });
    expect(afterCorrection(now, { ...startFields(now), value: 'Trace' })).toEqual({ value: 'Trace', unit: 'mg/dL' });
  });
  it('STORY-114 a unit chosen for a number is not sent with a word where none is printed', () => {
    expect(check(nil, { value: 'Trace', unit: 'mg/dL' })).toEqual({ ok: true, body: body('Trace') });
  });
  it('STORY-114 which form: words while what is typed reads as words', () => {
    expect([wordForm(nil, 'Nil'), wordForm(nil, ''), wordForm(nil, 'Tra'), wordForm(nil, '0.5'), wordForm(nil, '<5')]).toEqual([true, true, true, false, false]);
    const n = { ...nil, value: '12' };
    expect([wordForm(n, '12'), wordForm(n, ''), wordForm(n, 'N'), wordForm(n, 'Nil')]).toEqual([false, false, false, true]);
  });

  it('STORY-114 after "Type a word instead", what is neither is not asked for as a number', () => {
    const n = { markerCode: 'URINE_PROTEIN', value: '12', unit: 'mg/dL' };
    for (const typed of ['', 'maybe', '1,5']) expect(check(n, { value: typed, words: true })).toEqual({ ok: false, issue: 'word' });
    expect(check(n, { value: '14', words: true })).toEqual({ ok: true, body: numberBody('14', 'mg/dL', 14, 'mg/dL') });
    expect(check(n, { value: 'maybe' })).toEqual({ ok: false, issue: 'number' });
  });
  it('STORY-114 "Type a word instead" keeps what is typed, and "Correct" starts again with a number', async () => {
    const s = createCorrection({ api: { read: async () => ({ ok: true as const, value: { ...value, valueOriginal: '12' } }), correct: async () => ({ ok: true }) } as never, token: async () => 't' });
    await s.open('v-1'); s.edit(); s.setValue('13'); s.typeWords();
    expect(s.state().fields).toMatchObject({ value: '13', words: true });
    s.back(); s.edit();
    expect(s.state().fields.words).toBeUndefined();
  });

  const value: CorrectionValue = { id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Protein Nil', markerCode: null, valueOriginal: 'Nil', unitOriginal: null, valueNormalised: null, unitNormalised: null, refRangeText: 'Nil', refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'confirmed', version: 2, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14' };
  const store = async (correct: () => Promise<unknown>) => {
    const api = { read: vi.fn(async () => ({ ok: true as const, value })), correct: vi.fn(correct) };
    const s = createCorrection({ api: api as never, token: async () => 't' });
    await s.open('v-1'); s.edit(); s.setValue('Trace'); s.next(); s.setReason('read_wrong'); await s.save();
    return { s, api };
  };
  it('STORY-114 it is sent with the reason, through the same request as a number', async () => {
    const { api } = await store(async () => ({ ok: true, version: 3 }));
    expect(api.correct).toHaveBeenCalledWith('t', { p_value_id: 'v-1', p_expected_version: 2, ...body('Trace', '', null), p_reason_code: 'read_wrong', p_reason: null });
  });
  it('STORY-114 a server refusal does not ask for a number', async () => {
    const { s } = await store(async () => ({ ok: false, kind: 'invalid_value' }));
    expect(s.state().fieldIssue).toBe('word');
  });
});
