// STORY-011 AC-2 and AC-3 (S5-A8): reading a date off a report. Day first (5/3/2019 is the 5th of March), no library rollover (31 February is not 3 March), a date-only string that no time zone can move, and
// the choice between the collection, the reporting and the printing date. The golden half on the real PDFs is golden/STORY-011.metadata.test.ts (fx38 prints all three).
// Contract (the builders' signatures, packages/core/src/extraction/metadata.ts):
//   `parseDate(text: string): string | null`  the first date written in the text, as 'YYYY-MM-DD'; null when there is none or it does not exist (never a Date, never a rollover);
//   `suggestReportDate(pageTexts: string[], today?: string): string | null`  'YYYY-MM-DD' or null; `today` ('YYYY-MM-DD') stands in for the clock in tests; a date after today is not suggested (OPEN-6).
// Rule of A-Q12 as the story words it: the date the sample was collected; else the reporting date; never the printing date alone; never a date of birth.
// The whole file also runs in three time zones (below, in child processes), because a Date object would move the day.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseDate, suggestReportDate } from '../src/extraction/metadata.ts';

const TODAY = '2026-12-22';
const S = (t: string) => suggestReportDate([t], TODAY);

describe('STORY-011 AC-2 a date is read day first and checked against the calendar', () => {
  it.each([
    ['05/03/2019'], ['05-Mar-2019'], ['5 March 2019'], ['2019-03-05'], ['05.03.2019'], ['5/3/2019'], ['05-03-2019'], ['5-Mar-2019'], ['5 MARCH 2019'], ['05 mar 2019'],
  ])('STORY-011 AC-2 "%s" gives 2019-03-05', (text) => {
    expect(parseDate(text)).toBe('2019-03-05');
  });

  it('STORY-011 AC-2 05/03/2019 is the 5th of March and not the 3rd of May (the swap is the bug this test is for)', () => {
    expect(parseDate('05/03/2019')).not.toBe('2019-05-03');
    expect(parseDate('03/05/2019')).toBe('2019-05-03');
    expect(parseDate('12/11/2020')).toBe('2020-11-12');
  });

  it('STORY-011 AC-2 13/13/2019 gives null', () => {
    expect(parseDate('13/13/2019')).toBeNull();
  });

  it('STORY-011 AC-2 a date that does not exist gives null: 31/02/2019, 29/02/2019, 31/04/2019, 00/05/2019 (no rollover to March)', () => {
    for (const t of ['31/02/2019', '29/02/2019', '31/04/2019', '00/05/2019', '30/02/2020', '32/01/2019']) expect(parseDate(t), t).toBeNull();
  });

  it('STORY-011 AC-2 29/02/2020 is a real date (2020 is a leap year)', () => {
    expect(parseDate('29/02/2020')).toBe('2020-02-29');
    expect(parseDate('29 February 2020')).toBe('2020-02-29');
    expect(parseDate('29/02/2100')).toBeNull(); // 2100 is not a leap year
    expect(parseDate('29/02/2000')).toBe('2000-02-29'); // 2000 is
  });

  it('STORY-011 AC-2 month names: "5 Sept 2019" and "05 SEP 2019" both give 2019-09-05, and every month name and its short form is read', () => {
    expect(parseDate('5 Sept 2019')).toBe('2019-09-05');
    expect(parseDate('05 SEP 2019')).toBe('2019-09-05');
    const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    names.forEach((n, i) => {
      const mm = String(i + 1).padStart(2, '0');
      expect(parseDate(`10 ${n} 2021`), n).toBe(`2021-${mm}-10`);
      expect(parseDate(`10 ${n.slice(0, 3)} 2021`), n.slice(0, 3)).toBe(`2021-${mm}-10`);
    });
  });

  it('STORY-011 AC-2 a date inside a sentence or after a label is found, and text with no date gives null', () => {
    expect(parseDate('Sample Date: 14-03-2026 Report Date: 15-03-2026')).toBe('2026-03-14');
    expect(parseDate('The sample was taken on 5 March 2019 at the clinic.')).toBe('2019-03-05');
    expect(parseDate('')).toBeNull();
    expect(parseDate('no date here, only 212 mg/dL and 3 / 4')).toBeNull();
    expect(parseDate('5 Foo 2019')).toBeNull();
  });

  it('STORY-011 AC-2 the result is a plain string, not a Date, and it is the same string every time', () => {
    const v = parseDate('05/03/2019');
    expect(typeof v).toBe('string');
    expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('STORY-011 AC-2 input that is not text gives null and does not throw', () => {
    for (const bad of [null, undefined, 20190305, {}, []] as unknown[]) { expect(() => parseDate(bad as never)).not.toThrow(); expect(parseDate(bad as never)).toBeNull(); }
  });
});

describe('STORY-011 AC-3 the collection date, else the reporting date, never the printing date alone', () => {
  it('STORY-011 AC-3 collection, reporting and printing dates present: the collection date', () => {
    expect(S('Report ID: SP-38-0001 Sample Collected: 08-07-2026 Reported: 09-07-2026 Printed: 12-07-2026 LIPID PROFILE')).toBe('2026-07-08');
  });
  it('STORY-011 AC-3 the choice follows the label, not the order on the page (printing first, collection last)', () => {
    expect(S('Printed: 12-07-2026 Reported: 09-07-2026 Sample Collected: 08-07-2026')).toBe('2026-07-08');
    expect(S('Reported: 09-07-2026 Sample Collected: 08-07-2026')).toBe('2026-07-08');
  });
  it('STORY-011 AC-3 reporting and printing dates only: the reporting date', () => {
    expect(S('Reported: 09-07-2026 Printed: 12-07-2026')).toBe('2026-07-09');
    expect(S('Printed: 12-07-2026 Reported: 09-07-2026')).toBe('2026-07-09');
  });
  it('STORY-011 AC-3 a printing date only gives null (the story names no fallback to it)', () => {
    expect(S('Printed: 12-07-2026')).toBeNull();
    expect(S('Printed On: 12-07-2026 Page 1 of 2')).toBeNull();
  });
  it('STORY-011 AC-3 the label spellings of the fixtures: Sample Collected, Collected On, Sample Date, Reported, Report Date', () => {
    expect(S('Collected On: 03-04-2025 Printed: 10-04-2025')).toBe('2025-04-03');
    expect(S('Sample Date: 14-03-2026 Report Date: 15-03-2026')).toBe('2026-03-14');
    expect(S('Sample Collected: 08-07-2026')).toBe('2026-07-08');
    expect(S('Report Date: 09-07-2026 Printed: 12-07-2026')).toBe('2026-07-09');
    expect(S('Reported On: 09-07-2026')).toBe('2026-07-09');
  });
  it('STORY-011 AC-3 the date is day first with a label too: Sample Date 05-03-2019 is the 5th of March', () => {
    expect(S('Sample Date: 05-03-2019')).toBe('2019-03-05');
  });
  it('STORY-011 AC-3 a date of birth is never the date of the report', () => {
    expect(S('Date of Birth: 12-03-1980 Patient Name: Test Patient A')).toBeNull();
    expect(S('DOB: 12-03-1980 Reported: 09-07-2026')).toBe('2026-07-09');
  });
  it('STORY-011 AC-3 a date that does not exist is not suggested, and the next label is tried', () => {
    expect(S('Sample Collected: 31-02-2026')).toBeNull();
    expect(S('Sample Collected: 31-02-2026 Reported: 09-07-2026')).toBe('2026-07-09');
  });
  it('STORY-011 AC-3 the report is read as lines and as pages: labels on separate lines, and a collection date on a later page than the reporting date', () => {
    expect(S('Sample Collected: 08-07-2026\nReported: 09-07-2026\nPrinted: 12-07-2026')).toBe('2026-07-08');
    expect(suggestReportDate(['Reported: 09-07-2026 Printed: 12-07-2026', 'Sample Collected: 08-07-2026'], TODAY)).toBe('2026-07-08');
    expect(suggestReportDate(['Page 1 of 2', 'Reported: 09-07-2026'], TODAY)).toBe('2026-07-09');
    expect(suggestReportDate([], TODAY)).toBeNull();
  });
  it('STORY-011 AC-3 no date at all gives null', () => {
    expect(S('Total Cholesterol 212 mg/dL')).toBeNull();
    expect(S('')).toBeNull();
  });
  it('STORY-011 AC-3 (OPEN-6) a date after today is not suggested; today itself is', () => {
    expect(S('Sample Collected: 23-12-2026')).toBeNull();
    expect(S('Sample Collected: 05-03-2027')).toBeNull();
    expect(S('Sample Collected: 22-12-2026')).toBe('2026-12-22');
    expect(S('Sample Collected: 21-12-2026')).toBe('2026-12-21');
    // with the real clock: a date far in the future is empty whatever day the test runs
    expect(suggestReportDate(['Sample Collected: 01-01-2999'])).toBeNull();
  });
  it('STORY-011 AC-3 input that is not text gives null and does not throw', () => {
    for (const bad of [null, undefined, 7, {}, [null], [7]] as unknown[]) { expect(() => suggestReportDate(bad as never, TODAY)).not.toThrow(); expect(suggestReportDate(bad as never, TODAY)).toBeNull(); }
  });
});

describe('STORY-011 AC-2 the same text gives the same strings in three time zones', () => {
  const CASES = ['05/03/2019', '05-Mar-2019', '5 March 2019', '2019-03-05', '29/02/2020', '31/12/2019', '01/01/2020', '13/13/2019', '31/02/2019'];
  const SUGGEST = ['Sample Collected: 08-07-2026 Reported: 09-07-2026 Printed: 12-07-2026', 'Reported: 31-12-2025', 'Sample Date: 01-01-2026', 'Printed: 12-07-2026'];
  const inProcess = JSON.stringify({ parse: CASES.map((c) => parseDate(c)), suggest: SUGGEST.map((c) => suggestReportDate([c], TODAY)) });
  const module = pathToFileURL(resolve(import.meta.dirname, '../src/extraction/metadata.ts')).href;
  const script = `import { parseDate, suggestReportDate } from ${JSON.stringify(module)}; const C = ${JSON.stringify(CASES)}; const S = ${JSON.stringify(SUGGEST)}; process.stdout.write(JSON.stringify({ parse: C.map((c) => parseDate(c)), suggest: S.map((c) => suggestReportDate([c], ${JSON.stringify(TODAY)})) }));`;
  it.each(['America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata', 'Pacific/Kiritimati', 'UTC'])('STORY-011 AC-2 under TZ=%s every date comes out as the same string', (tz) => {
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
    expect(out).toBe(inProcess);
    expect(JSON.parse(out).parse[0]).toBe('2019-03-05');
  });
});
