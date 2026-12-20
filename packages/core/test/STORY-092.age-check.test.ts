// STORY-092 AC1 and AC11 (core part), STORY-100 AC7 (clock): who counts as under 18 "today". Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.5.
//   src/age.ts exports
//     todayInIndia(now: Date): string                      -- the calendar date in Asia/Kolkata (UTC+05:30, no daylight saving) as 'YYYY-MM-DD' (S3-Q2)
//     eighteenthBirthday(dob: string): string              -- 'YYYY-MM-DD'; for 29 February births in a year with no 29 February it is 1 March
//     isEighteenOrOver(dob: string, today: string): boolean -- true on the 18th birthday itself
//     consentKindForNewProfile(dob: string, today: string): 'parental' | 'managed_adult'   -- under 18 needs the FS-4 parental step
// Dates are ISO strings so no time zone can leak in; only todayInIndia looks at a clock. The leap-day rule is our reading (the same as PostgreSQL's
// age()); compliance to confirm (docs/testing/SLICE3_ACCEPTANCE.md section 7).
import { describe, expect, it } from 'vitest';
import { consentKindForNewProfile, eighteenthBirthday, isEighteenOrOver, todayInIndia } from '../src/age.ts';

describe('STORY-092 AC1 FS-4 is required under 18 (day before, day of, day after the 18th birthday)', () => {
  const dob = '2008-12-20';
  it('STORY-092 AC1 the day before the 18th birthday the person is under 18 and the parental step is required', () => {
    expect(isEighteenOrOver(dob, '2026-12-19')).toBe(false);
    expect(consentKindForNewProfile(dob, '2026-12-19')).toBe('parental');
  });
  it('STORY-092 AC1 on the 18th birthday the person is an adult and no parental step is needed', () => {
    expect(isEighteenOrOver(dob, '2026-12-20')).toBe(true);
    expect(consentKindForNewProfile(dob, '2026-12-20')).toBe('managed_adult');
  });
  it('STORY-092 AC1 the day after, still an adult', () => {
    expect(isEighteenOrOver(dob, '2026-12-21')).toBe(true);
    expect(consentKindForNewProfile(dob, '2026-12-21')).toBe('managed_adult');
  });
  it('STORY-092 AC1 a ten-year-old and a newborn need the parental step; an 80-year-old does not', () => {
    expect(consentKindForNewProfile('2016-05-05', '2026-12-20')).toBe('parental');
    expect(consentKindForNewProfile('2026-12-19', '2026-12-20')).toBe('parental');
    expect(consentKindForNewProfile('1946-01-01', '2026-12-20')).toBe('managed_adult');
  });
  it('STORY-092 AC1 the year, month and day each matter: same day and month a year early is under 18, same day a month early too', () => {
    expect(isEighteenOrOver('2009-12-20', '2026-12-20')).toBe(false);
    expect(isEighteenOrOver('2008-12-21', '2026-12-20')).toBe(false);
    expect(isEighteenOrOver('2008-01-31', '2026-01-30')).toBe(false);
    expect(isEighteenOrOver('2008-01-31', '2026-01-31')).toBe(true);
    expect(isEighteenOrOver('2008-11-30', '2026-12-01')).toBe(true);
  });
});

describe('STORY-100 AC7 / S3-Q2 "today" is the calendar date in Asia/Kolkata', () => {
  it('STORY-100 AC7 todayInIndia moves to the next date at 18:30 UTC, which is midnight in India', () => {
    expect(todayInIndia(new Date('2026-12-20T18:29:59.999Z'))).toBe('2026-12-20');
    expect(todayInIndia(new Date('2026-12-20T18:30:00.000Z'))).toBe('2026-12-21');
  });
  it('STORY-100 AC7 and across a month and a year end', () => {
    expect(todayInIndia(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
    expect(todayInIndia(new Date('2027-02-28T18:30:00Z'))).toBe('2027-03-01');
    expect(todayInIndia(new Date('2026-12-20T00:00:00Z'))).toBe('2026-12-20');
  });
  it('STORY-100 AC7 a person whose 18th birthday is tomorrow in India is refused, even when the UTC date already equals the birthday', () => {
    // 2026-12-21 00:00 in India is 2026-12-20 18:30 UTC. dob 2008-12-22: the 18th birthday is the 22nd, tomorrow in India.
    expect(isEighteenOrOver('2008-12-22', todayInIndia(new Date('2026-12-21T18:29:59Z')))).toBe(false);
    expect(isEighteenOrOver('2008-12-22', todayInIndia(new Date('2026-12-21T18:30:00Z')))).toBe(true);
  });
  it('STORY-100 AC7 a person whose 18th birthday is today in India is accepted at 00:00 India time, when the UTC date is still the day before', () => {
    const now = new Date('2026-12-20T18:30:00Z'); // 21 Dec 00:00 in India, 20 Dec in UTC
    expect(now.toISOString().slice(0, 10)).toBe('2026-12-20');
    expect(isEighteenOrOver('2008-12-21', todayInIndia(now))).toBe(true);
  });
});

describe('STORY-092 / STORY-100 the 18th birthday', () => {
  it('STORY-100 AC7 eighteenthBirthday adds 18 years', () => {
    expect(eighteenthBirthday('2008-12-21')).toBe('2026-12-21');
    expect(eighteenthBirthday('1999-01-01')).toBe('2017-01-01');
  });
  it('STORY-100 AC7 a 29 February birth turns 18 on 1 March when the year has no 29 February, and on 29 February when it has one', () => {
    expect(eighteenthBirthday('2008-02-29')).toBe('2026-03-01');
    expect(eighteenthBirthday('2004-02-29')).toBe('2022-03-01');
    expect(isEighteenOrOver('2008-02-29', '2026-02-28')).toBe(false);
    expect(isEighteenOrOver('2008-02-29', '2026-03-01')).toBe(true);
    expect(eighteenthBirthday('2012-02-29')).toBe('2030-03-01');
    expect(eighteenthBirthday('2000-02-29')).toBe('2018-03-01');
  });
  it('STORY-092 AC11 nothing is decided by the clock after creation: consentKindForNewProfile is about a new profile only, and the same date of birth gives different answers only as "today" moves', () => {
    expect(consentKindForNewProfile('2008-12-21', '2026-12-20')).toBe('parental');
    expect(consentKindForNewProfile('2008-12-21', '2026-12-21')).toBe('managed_adult');
  });
  it('STORY-092 AC1 bad input is a programming error, not a silent "adult": a malformed date throws', () => {
    expect(() => isEighteenOrOver('20-12-2008', '2026-12-20')).toThrow();
    expect(() => isEighteenOrOver('2008-02-30', '2026-12-20')).toThrow();
    expect(() => isEighteenOrOver('2008-12-20', 'today')).toThrow();
    expect(() => consentKindForNewProfile('', '2026-12-20')).toThrow();
  });
});
