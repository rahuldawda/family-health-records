// STORY-011 AC-3 (S5-A8), clinical A-Q12 (docs/clinical/S5-A8-date-rule.md): dates that are not the date of the report are never read as it: printed, received, next due, expiry, registered, download and birth dates.
// A new file (the date-parse test is protected). `suggestReportDate(pageTexts, today)`; today is 2026-12-22. Synthetic text only.
import { describe, expect, it } from 'vitest';
import { suggestReportDate } from '../src/extraction/metadata.ts';

const S = (t: string) => suggestReportDate([t], '2026-12-22');
describe('STORY-011 AC-3 labels whose date is not the date of the report', () => {
  it.each(['Printed Date: 20-12-2026', 'Print Date: 20-12-2026', 'Received Date: 09-12-2026', 'Received On: 09-12-2026', 'Next Due Date: 01-12-2026', 'Next Due: 01-12-2026', 'Expiry Date: 01-12-2026', 'Date of Birth: 12-03-1980', 'Registered On: 08-12-2026'])('STORY-011 AC-3 "%s" alone gives no date', (t) => {
    expect(S(t)).toBeNull();
  });
  it('STORY-011 AC-3 "Printed Date" before "Report Date" gives the report date', () => {
    expect(S('Printed Date: 20-12-2026 Report Date: 10-12-2026')).toBe('2026-12-10');
  });
  it('STORY-011 AC-3 a registration or receipt date does not hide the reporting date', () => {
    expect(S('Registered On: 08-12-2026 Reported On: 10-12-2026')).toBe('2026-12-10');
    expect(S('Received Date: 09-12-2026 Report Date: 10-12-2026')).toBe('2026-12-10');
  });
  it('STORY-011 AC-3 a bare "Date:" at the start of a line is the report date, after another word it is not', () => {
    expect(S('Date: 10-12-2026')).toBe('2026-12-10');
    expect(S('Expiry Date: 01-12-2026 Next Due Date: 02-12-2026')).toBeNull();
  });
});
