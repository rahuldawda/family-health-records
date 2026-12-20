// STORY-100 AC3: the typed date of birth is checked before it is sent: a day from 1 to 31, a month from 1 to 12, a four-digit year, a real calendar
// date (31 February is refused) and not in the future. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.5.
//   src/date-of-birth.ts exports
//     checkDateOfBirth(input: { day: string; month: string; year: string }, today: string /* 'YYYY-MM-DD', todayInIndia() */):
//        { ok: true; iso: string }                                    -- iso is 'YYYY-MM-DD', zero-padded
//      | { ok: false; field: 'day' | 'month' | 'year' | 'date'; error: 'day' | 'month' | 'year' | 'not_a_date' | 'future' }
//     parseTypedDate(text: string): { day: string; month: string; year: string }   -- "12 3 1954", "12/3/1954", "12-3-1954", "12.3.1954"
// The first problem found is reported, in this order: day, month, year, real date, future. `error` is a key the catalogue maps to the design text
// ("Enter a day from 1 to 31", "Enter a month from 1 to 12", "Enter a year", "Date of birth cannot be in the future"; the 'not_a_date' text is the
// designer's). No age rule lives here: under 18 is the server's decision (STORY-100 AC8). The input is never echoed into an error.
import { describe, expect, it } from 'vitest';
import { checkDateOfBirth, parseTypedDate } from '../src/date-of-birth.ts';

const TODAY = '2026-12-20';
const check = (day: string, month: string, year: string, today = TODAY) => checkDateOfBirth({ day, month, year }, today);

describe('STORY-100 AC3 a valid date', () => {
  it('STORY-100 AC3 a typical date gives the ISO form, zero-padded', () => {
    expect(check('12', '3', '1954')).toEqual({ ok: true, iso: '1954-03-12' });
    expect(check('05', '03', '1954')).toEqual({ ok: true, iso: '1954-03-05' });
    expect(check('1', '1', '2000')).toEqual({ ok: true, iso: '2000-01-01' });
  });
  it('STORY-100 AC3 surrounding spaces are ignored', () => {
    expect(check(' 12 ', ' 3', '1954 ')).toEqual({ ok: true, iso: '1954-03-12' });
  });
  it('STORY-100 AC3 today and yesterday are accepted (the age rule is the server\'s), tomorrow is the future', () => {
    expect(check('20', '12', '2026')).toEqual({ ok: true, iso: '2026-12-20' });
    expect(check('19', '12', '2026')).toEqual({ ok: true, iso: '2026-12-19' });
    expect(check('21', '12', '2026')).toEqual({ ok: false, field: 'date', error: 'future' });
  });
  it('STORY-100 AC3 a leap day is a real date only in a leap year', () => {
    expect(check('29', '2', '2008')).toEqual({ ok: true, iso: '2008-02-29' });
    expect(check('29', '2', '2009')).toEqual({ ok: false, field: 'date', error: 'not_a_date' });
    expect(check('29', '2', '1900')).toEqual({ ok: false, field: 'date', error: 'not_a_date' });
    expect(check('29', '2', '2000')).toEqual({ ok: true, iso: '2000-02-29' });
  });
});

describe('STORY-100 AC3 each part is checked and the error names its field', () => {
  it('STORY-100 AC3 a day outside 1 to 31, empty or not a number is a day error', () => {
    for (const d of ['0', '32', '99', '-1', '', ' ', 'ab', '1.5', '1e1', '+3']) expect(check(d, '6', '1980'), `day "${d}"`).toEqual({ ok: false, field: 'day', error: 'day' });
  });
  it('STORY-100 AC3 a month outside 1 to 12, empty or not a number is a month error', () => {
    for (const m of ['0', '13', '99', '', 'x', 'Jun', '1.5']) expect(check('5', m, '1980'), `month "${m}"`).toEqual({ ok: false, field: 'month', error: 'month' });
  });
  it('STORY-100 AC3 a year that is not exactly four digits is a year error', () => {
    for (const y of ['', '80', '198', '19800', '19a0', ' ', '-1980', '0x7BC']) expect(check('5', '6', y), `year "${y}"`).toEqual({ ok: false, field: 'year', error: 'year' });
  });
  it('STORY-100 AC3 31 February, 31 April and 30 February are refused as not a real date', () => {
    for (const [d, m] of [['31', '2'], ['30', '2'], ['31', '4'], ['31', '6'], ['31', '9'], ['31', '11']] as const) expect(check(d, m, '1990'), `${d}/${m}`).toEqual({ ok: false, field: 'date', error: 'not_a_date' });
    expect(check('31', '1', '1990')).toEqual({ ok: true, iso: '1990-01-31' });
    expect(check('30', '4', '1990')).toEqual({ ok: true, iso: '1990-04-30' });
  });
  it('STORY-100 AC3 a date in the future is refused, by year, by month and by day', () => {
    expect(check('1', '1', '2027')).toEqual({ ok: false, field: 'date', error: 'future' });
    expect(check('1', '1', '2999')).toEqual({ ok: false, field: 'date', error: 'future' });
    expect(check('1', '1', '2027', '2026-12-20')).toMatchObject({ error: 'future' });
    expect(check('1', '1', '2027', '2027-01-01')).toEqual({ ok: true, iso: '2027-01-01' });
  });
  it('STORY-100 AC3 the first problem is the one reported: day before month before year before date', () => {
    expect(check('32', '13', '19')).toMatchObject({ field: 'day' });
    expect(check('5', '13', '19')).toMatchObject({ field: 'month' });
    expect(check('5', '6', '19')).toMatchObject({ field: 'year' });
    expect(check('31', '2', '2999')).toMatchObject({ error: 'not_a_date' });
  });
  it('STORY-100 AC3 an error never contains the typed text (no personal data in what the screen or a log might receive)', () => {
    const r = check('31', '2', '1954');
    expect(JSON.stringify(r)).not.toMatch(/1954|31/);
  });
});

describe('STORY-100 AC3 typed entry on mobile: one box, "12 3 1954"', () => {
  it('STORY-100 AC3 splits on spaces, slashes, dashes and dots', () => {
    for (const t of ['12 3 1954', '12/3/1954', '12-3-1954', '12.3.1954', '  12   3   1954  ', '12 / 3 / 1954']) expect(parseTypedDate(t), t).toEqual({ day: '12', month: '3', year: '1954' });
  });
  it('STORY-100 AC3 missing parts come back empty so the field errors name what is missing', () => {
    expect(parseTypedDate('12 3')).toEqual({ day: '12', month: '3', year: '' });
    expect(parseTypedDate('12')).toEqual({ day: '12', month: '', year: '' });
    expect(parseTypedDate('')).toEqual({ day: '', month: '', year: '' });
  });
  it('STORY-100 AC3 more than three parts are not silently dropped: the extra text lands in the year so it fails the four-digit check', () => {
    const r = checkDateOfBirth(parseTypedDate('12 3 1954 99'), TODAY);
    expect(r).toMatchObject({ ok: false, field: 'year' });
  });
  it('STORY-100 AC3 the whole chain: typed text to a result', () => {
    expect(checkDateOfBirth(parseTypedDate('12 3 1954'), TODAY)).toEqual({ ok: true, iso: '1954-03-12' });
    expect(checkDateOfBirth(parseTypedDate('31 2 1954'), TODAY)).toMatchObject({ error: 'not_a_date' });
  });
});
