// STORY-114 (design review of 113/114): a result in words ("Nil") is corrected word to word. The words accepted are the parser's own text values. Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { checkCorrection, createCorrection, startFields, type Content, type CorrectionValue } from '../src/index.ts';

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
  it.each(['', 'maybe', 'Nil Nil', '5', '<5', 'x'.repeat(101)])('STORY-114 "%s" is not a result the parser reads as words: nothing is sent', (typed) => {
    expect(check(nil, { value: typed })).toEqual({ ok: false, issue: 'word' });
  });
  it('STORY-114 the same word is "Nothing was changed"', () => {
    expect(check(nil, {})).toEqual({ ok: false, issue: 'nothing' });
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
