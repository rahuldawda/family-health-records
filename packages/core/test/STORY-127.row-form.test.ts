// STORY-127: the one form of a row: the name on the paper or a test of the list, with value, unit and range filled in. Made-up values.
import { describe, expect, it } from 'vitest';
import { answerOf, asksSample, checkForm, checkReading, EMPTY_FORM, formTitle, isUnreadable, nameOfRow, needsForm, paperForm, shownForm, unitChoices, type ReviewValue } from '../src/review/index.ts';

const val = (o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.02], rawText: 'MAGNESIUM 2.1 mg/dL 1.8 - 2.6', markerCode: null, printedName: 'MAGNESIUM', printedHeading: null, waitReason: 'name_unknown', version: 3,
  valueOriginal: '2.1', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: '1.8 - 2.6', refLow: 1.8, refHigh: 2.6, flag: null, origin: 'parser', status: 'pending', ...o,
});
const listed = (o: Partial<ReviewValue> = {}): ReviewValue => val({ markerCode: 'HGB', printedName: 'Haemoglobin', valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL', refRangeText: '13 - 17', refLow: 13, refHigh: 17, waitReason: 'not_digital', ...o });

describe('STORY-127 which rows could not be read', () => {
  it('STORY-127 a name that is not in the list is a new test: it has a form, and it is not "could not be read"', () => {
    expect(needsForm(val())).toBe(true); expect(isUnreadable(val())).toBe(false);
  });
  it('STORY-127 no number, or no name at all, could not be read', () => {
    expect(isUnreadable(val({ valueOriginal: null }))).toBe(true);
    expect(isUnreadable(val({ printedName: null, rawText: '2.1 mg/dL' }))).toBe(true);
    expect(isUnreadable(listed({ valueOriginal: ' ' }))).toBe(true);
    expect(isUnreadable(listed())).toBe(false); expect(needsForm(listed())).toBe(false);
  });
});

describe('STORY-127 a row stored before names were kept', () => {
  const old = val({ printedName: null, waitReason: null });
  it('STORY-127 has the name from its printed line: it is no empty row, its form is filled in, and it can be ticked', () => {
    expect([isUnreadable(old), nameOfRow(old), formTitle(old)]).toEqual([false, 'MAGNESIUM', 'test']);
    expect(paperForm(old)).toMatchObject({ use: 'own', name: 'MAGNESIUM', value: '2.1', unit: 'mg/dL', range: '1.8 - 2.6' });
    expect(answerOf(old, { kind: 'same' })).toMatchObject({ ok: true, answer: { kind: 'own', body: { p_own_test_name: 'MAGNESIUM' } } });
  });
  it('STORY-127 no test is chosen for it', () => { expect(paperForm(val({ printedName: null, rawText: 'HAEMOGLOBIN 2.1 mg/dL' })).markerCode).toBeNull(); });
});

describe('STORY-127 the name carries the sample when the paper prints it', () => {
  it.each([
    ['CALCIUM', 'urine', 'CALCIUM, urine'], ['Magnesium', 'blood', 'Magnesium'], ['Magnesium', 'none', 'Magnesium'], ['Urine colour', 'urine', 'Urine colour'], ['Sodium', 'unclear', 'Sodium'], ['Sodium', null, 'Sodium'],
  ])('STORY-127 %s under %s is "%s"', (printedName, printedSample, name) => {
    expect(nameOfRow(val({ printedName, printedSample }))).toBe(name);
    expect(nameOfRow(val({ ownTestName: printedName, printedName: 'X', printedSample }))).toBe(name);
  });
  it('STORY-127 a listed test has the name of the list; with no name at all the whole line is shown', () => {
    expect([nameOfRow(listed({ printedName: 'Hb' })), nameOfRow(val({ printedName: ' ', valueOriginal: null }))]).toEqual(['Hemoglobin', 'MAGNESIUM 2.1 mg/dL 1.8 - 2.6']);
  });
  it('STORY-127 the sample is asked for while neither the paper nor the name says it', () => {
    const asks = (printedSample: string | null, name: string, use: 'own' | 'listed' = 'own') => asksSample(val({ printedSample }), { use, name });
    expect([asks('unclear', 'Calcium'), asks(null, 'Calcium')]).toEqual([true, true]);
    expect([asks('unclear', 'Calcium, urine'), asks('unclear', 'Calcium, serum'), asks('blood', 'Calcium'), asks('none', 'Calcium'), asks('unclear', 'Calcium', 'listed')]).toEqual([false, false, false, false, false]);
  });
});

describe('STORY-127 the form is filled in from the paper', () => {
  it('STORY-127 a new test opens with its name, value, unit and range, on "Keep the name on the paper"', () => {
    expect(paperForm(val())).toEqual({ use: 'own', name: 'MAGNESIUM', markerCode: null, value: '2.1', unit: 'mg/dL', range: '1.8 - 2.6' });
    expect(formTitle(val())).toBe('test');
  });
  it('STORY-127 a listed test opens on its test; with no number the title asks for the number, with nothing read it says so', () => {
    expect(paperForm(listed())).toMatchObject({ use: 'listed', markerCode: 'HGB', value: '13.8' });
    expect(formTitle(listed())).toBe('fix');
    expect(formTitle(listed({ valueOriginal: null }))).toBe('number');
    expect(formTitle(val({ valueOriginal: null }))).toBe('number');
    expect(formTitle(val({ valueOriginal: null, printedName: null }))).toBe('nothing');
  });
  it('STORY-127 choosing a test empties nothing: a unit it does not take stays, first in the choices, and is asked about', () => {
    const f = { ...paperForm(val({ unitOriginal: 'mmol/L' })), use: 'listed' as const, markerCode: 'HGB' };
    expect(unitChoices(f).chosen).toBe('mmol/L'); expect(unitChoices(f).units[0]).toBe('mmol/L'); expect(unitChoices(f).units).toContain('g/dL');
    expect(checkForm(val({ unitOriginal: 'mmol/L' }), f)).toEqual({ ok: false, issues: { unit: 'fit' } });
  });
  it('STORY-127 a printed unit written another way is the one of the list, and an empty unit is never filled in', () => {
    expect(unitChoices({ ...paperForm(listed()), unit: 'G/DL' }).chosen).toBe('g/dL');
    expect(unitChoices({ ...paperForm(listed()), unit: '' })).toMatchObject({ chosen: '' });
  });
});

describe('STORY-127 "Done"', () => {
  it('STORY-127 with nothing changed it is a tick', () => {
    expect(checkForm(val(), paperForm(val()))).toEqual({ ok: true, form: { kind: 'same' } });
    expect(checkForm(listed({ unitOriginal: 'odd' }), paperForm(listed({ unitOriginal: 'odd' })))).toEqual({ ok: true, form: { kind: 'same' } });
  });
  it('STORY-127 an empty name and an empty number are said at their fields', () => {
    expect(checkForm(val(), { ...paperForm(val()), name: ' ', value: '' })).toEqual({ ok: false, issues: { name: 'missing', value: 'missing' } });
    expect(checkForm(listed(), { ...paperForm(listed()), value: '' })).toEqual({ ok: false, issues: { value: 'missing' } });
    expect(checkForm(val(), { ...paperForm(val()), use: 'listed' })).toEqual({ ok: false, issues: { test: true } });
    expect(checkForm(listed(), { ...paperForm(listed()), range: '17 - 13' })).toEqual({ ok: false, issues: { range: 'reversed' } });
  });
  it('STORY-127 a sign typed before the number is kept for a listed test', () => {
    const c = checkForm(listed(), { ...paperForm(listed()), value: '<13.8' });
    expect(c).toMatchObject({ ok: true, form: { kind: 'listed', fields: { sign: '<', value: '13.8' } } });
    if (c.ok) { expect(shownForm(listed(), c.form)).toMatchObject({ markerCode: 'HGB', value: '<13.8', unit: 'g/dL' }); expect(paperForm(listed(), c.form).value).toBe('<13.8'); }
  });
  it('STORY-127 a changed name is shown and opens again as it was left', () => {
    const f = { ...paperForm(val()), name: 'Magnesium, Serum' };
    const c = checkForm(val(), f);
    expect(c.ok && shownForm(val(), c.form)).toEqual({ markerCode: null, ownTestName: 'Magnesium, Serum', value: '2.1', unit: 'mg/dL', range: '1.8 - 2.6' });
    if (c.ok) expect(paperForm(val(), c.form)).toEqual(f);
  });
});

describe('STORY-127 a value typed in by hand', () => {
  it('STORY-127 a test that is not in the list is kept under its name; the range may be empty', () => {
    const c = checkReading({ ...EMPTY_FORM, name: 'Canary index', value: '12', unit: 'zz' });
    expect(c).toMatchObject({ ok: true, reading: { p_marker_code: null, p_own_test_name: 'Canary index', p_ref_range_text: null } });
  });
  it('STORY-127 a name that is in the list word for word is asked to be chosen, never chosen for the person', () => {
    expect(checkReading({ ...EMPTY_FORM, name: 'Hemoglobin', value: '12', unit: 'g/dL' })).toMatchObject({ ok: false, issues: { test: true } });
    expect(checkReading({ ...EMPTY_FORM, use: 'listed', name: 'Hemoglobin', markerCode: 'HGB', value: '12', unit: 'g/dL' })).toMatchObject({ ok: true, reading: { p_marker_code: 'HGB' } });
  });
  it('STORY-127 an empty form says what to type', () => { expect(checkReading(EMPTY_FORM)).toEqual({ ok: false, issues: { name: 'missing', value: 'missing' } }); });
});
