// STORY-114 (OD-037; design-manager, 23 Dec 2026): a result with a sign ("< 5") can be corrected too, and the value of a report's list carries what "Correct" needs. Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { checkCorrection, createCorrection, createReportValues, listReportValues, shownValue, signChoices, startFields, type CorrectionValue, type ReviewValue } from '../src/index.ts';

const now = (value: string) => ({ markerCode: 'LDL_C', value, unit: 'mg/dL' });
const body = (value: string, plain: number | null) => ({ p_value_original: value, p_unit_original: 'mg/dL', p_value_normalised: plain, p_unit_normalised: plain === null ? null : 'mg/dL', p_marker_code: 'LDL_C' });
const check = (stored: string, typed: Partial<ReturnType<typeof startFields>>) => checkCorrection(now(stored), { ...startFields(now(stored)), ...typed });

describe('STORY-114 the sign and the number are two fields', () => {
  it.each([['< 5', '<', '5'], ['<5', '<', '5'], ['≤ 5', '<=', '5'], ['>= 5', '>=', '5'], ['≥5', '>=', '5'], ['> 1.5', '>', '1.5']])('STORY-114 "%s" starts as sign %s and number %s', (stored, sign, number) => {
    expect(startFields(now(stored))).toEqual({ markerCode: 'LDL_C', value: number, unit: 'mg/dL', sign });
  });
  it('STORY-114 a plain number starts with no sign', () => {
    expect(startFields(now('5')).sign).toBeUndefined();
  });
  it.each(['<5', '< 5', '≥ 5', '>5'])('STORY-114 "%s" typed in the number field is refused: the sign is chosen below it', (typed) => {
    expect(check('5', { value: typed })).toEqual({ ok: false, issue: 'numberOnly' });
  });
  it('STORY-114 "< 5" corrected to 5 is a plain number again', () => {
    expect(check('< 5', { sign: '' })).toEqual({ ok: true, body: body('5', 5) });
  });
  it('STORY-114 5 corrected to "< 5" is stored as "<5" with no number to draw or compute with', () => {
    expect(check('5', { sign: '<' })).toEqual({ ok: true, body: body('<5', null) });
  });
  it('STORY-114 "< 5" corrected to "< 8" keeps the sign and no number', () => {
    expect(check('< 5', { value: '8' })).toEqual({ ok: true, body: body('<8', null) });
    expect(check('≤ 5', { value: '8' })).toEqual({ ok: true, body: body('≤8', null) });
    expect(check('< 5', { sign: '>' })).toEqual({ ok: true, body: body('>5', null) });
  });
  it.each(['< 5', '<5', '< 5.0'])('STORY-114 "%s" saved as it is, is "Nothing was changed"', (stored) => {
    expect(check(stored, { value: '5' })).toEqual({ ok: false, issue: 'nothing' });
  });
  it('STORY-114 only the unit of "< 5": the printed text is kept', () => {
    const r = check('< 5', { unit: 'mmol/L' });
    expect(r.ok && r.body).toEqual({ p_value_original: '< 5', p_unit_original: 'mmol/L', p_value_normalised: null, p_unit_normalised: null, p_marker_code: 'LDL_C' });
  });
  it('STORY-114 "or equal" is offered only when the value has it, and stays offered', () => {
    expect(signChoices('5')).toEqual(['', '<', '>']);
    expect(signChoices('<= 5')).toEqual(['', '<', '<=', '>']);
    expect(signChoices('≥ 5')).toEqual(['', '<', '>', '>=']);
    expect(signChoices('5', ['<='])).toEqual(['', '<', '<=', '>']);
  });
  it('STORY-114 a value is shown as printed, and its sign and number stay on one line', () => {
    expect(shownValue('< 5')).toBe('<\u00a05');
    expect(shownValue('<5')).toBe('<5');
    expect(shownValue('142')).toBe('142');
  });
});

const ID = '11111111-1111-4111-8111-111111111111';
const value = (o: Partial<CorrectionValue> = {}): CorrectionValue => ({
  id: ID, documentId: 'd', profileId: 'p', pageNo: 1, bbox: null, rawText: 'LDL < 5', markerCode: 'LDL_C', valueOriginal: '< 5', unitOriginal: 'mg/dL',
  valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: 3, flag: 'H', origin: 'parser', status: 'confirmed', version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14', ...o,
});

describe('STORY-114 AC14 the old High or Low mark after a change of a signed result, when the value cannot be read again', () => {
  const save = async (typed: (s: ReturnType<typeof createCorrection>) => void) => {
    const read = vi.fn().mockResolvedValueOnce({ ok: true, value: value() }).mockResolvedValue({ ok: false, code: 'failed' });
    const store = createCorrection({ api: { read, correct: async () => ({ ok: true, version: 2 }), correctedIds: async () => new Set<string>() }, token: async () => 't' });
    await store.open(ID); store.edit(); typed(store); store.next(); store.setReason('read_wrong'); await store.save();
    return store.state().value;
  };
  it('STORY-114 another number or another sign drops it', async () => {
    expect((await save((s) => s.setValue('8')))?.flag).toBeNull();
    expect((await save((s) => s.setSign('>')))?.flag).toBeNull();
    expect((await save((s) => s.setSign('')))?.flag).toBeNull();
  });
  it('STORY-114 only the unit keeps it', async () => {
    expect((await save((s) => s.setUnit('mmol/L')))?.flag).toBe('H');
  });
});

const row = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: ID, documentId: 'd', profileId: 'p', pageNo: 1, bbox: null, rawText: 'LDL', markerCode: 'LDL_C', valueOriginal: '< 5', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'confirmed', ...o });

describe('STORY-114 AC1, AC6 the report list', () => {
  it('STORY-114 a signed result is listed as printed, on one line', () => {
    expect(listReportValues([row()])[0]!.value).toBe('<\u00a05');
  });
  it('STORY-114 AC6 after a correction the list is read again without going back to "loading"', async () => {
    let stored = '< 5';
    const ctl = createReportValues(async () => ({ ok: true, values: [row({ valueOriginal: stored })] }));
    await ctl.load('d');
    const seen: string[] = [];
    ctl.subscribe(() => seen.push(ctl.state().status));
    stored = '8';
    await ctl.refresh('d');
    expect(new Set(seen)).toEqual(new Set(['ready']));
    expect(ctl.state().values[0]!.value).toBe('8');
  });
});

describe('STORY-114 a number the report printed with commas', () => {
  const stored = { markerCode: 'LDL_C', value: '> 1,000', unit: 'mg/dL' };
  it('STORY-114 "> 1,000" opens as the sign and the number', () => {
    expect(startFields(stored)).toMatchObject({ sign: '>', value: '1,000' });
  });
  it('STORY-114 another sign keeps the number as printed', () => {
    expect(checkCorrection(stored, { ...startFields(stored), sign: '<' })).toMatchObject({ ok: true, body: { p_value_original: '<1,000', p_value_normalised: null } });
  });
  it('STORY-114 the sign taken away on purpose gives the number', () => {
    expect(checkCorrection(stored, { ...startFields(stored), sign: '' })).toMatchObject({ ok: true, body: { p_value_original: '1,000', p_value_normalised: 1000 } });
  });
  it('STORY-114 the same number typed without the comma is nothing changed', () => {
    expect(checkCorrection(stored, { ...startFields(stored), value: '1000' })).toEqual({ ok: false, issue: 'nothing' });
  });
});

// the grouping rule is the report parser's: Indian (1,50,000) and western (150,000); "1,5" is no number
describe('STORY-114 a number with commas, open, save untouched and edit', () => {
  it.each([['1,50,000', '', '1,50,000'], ['150,000', '', '150,000'], ['> 1,50,000', '>', '1,50,000'], ['<= 1,000', '<=', '1,000']])('STORY-114 "%s" opens with its sign apart, and saved untouched is "Nothing was changed"', (stored, sign, number) => {
    expect(startFields(now(stored))).toEqual({ markerCode: 'LDL_C', value: number, unit: 'mg/dL', ...(sign ? { sign } : {}) });
    expect(checkCorrection(now(stored), startFields(now(stored)))).toEqual({ ok: false, issue: 'nothing' });
  });
  it.each([['1,60,000', 160000], ['160,000', 160000]])('STORY-114 "%s" typed is stored as typed, with its number', (typed, plain) => {
    expect(check('1,50,000', { value: typed })).toEqual({ ok: true, body: body(typed, plain) });
  });
  it('STORY-114 with a sign, the typed number is stored as typed after the sign as printed', () => {
    expect(check('> 1,50,000', { value: '1,60,000' })).toEqual({ ok: true, body: body('>1,60,000', null) });
  });
  it.each(['1,5', '1,50', '0,200', '15,00,00'])('STORY-114 "%s" is refused, never read as another number', (typed) => {
    expect(check('142', { value: typed })).toEqual({ ok: false, issue: 'number' });
    expect(check('> 142', { value: typed })).toEqual({ ok: false, issue: 'number' });
  });
  it('STORY-114 a stored "> 1,5" opens with its sign apart, and cannot be saved as it stands', () => {
    expect(startFields(now('> 1,5'))).toMatchObject({ sign: '>', value: '1,5' });
    expect(checkCorrection(now('> 1,5'), startFields(now('> 1,5')))).toEqual({ ok: false, issue: 'number' });
  });
});
