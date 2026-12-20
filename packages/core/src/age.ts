// Who counts as under 18 "today" (STORY-092 AC1/AC11, STORY-100 AC7). Dates are ISO 'YYYY-MM-DD' strings so no time zone can leak in;
// only todayInIndia looks at a clock. Decisions: 18 is reckoned on the calendar date in Asia/Kolkata (S3-Q2); a 29 February birth turns 18 on
// 1 March in a year with no 29 February (same as PostgreSQL age()).

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // Asia/Kolkata is UTC+05:30 all year, no daylight saving

const isLeapYear = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y: number, m: number): number => (m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

function parseIso(value: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('Expected a date as YYYY-MM-DD');
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new Error('Not a real calendar date');
  return { y, m, d };
}

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

/** The calendar date in Asia/Kolkata at `now`, as 'YYYY-MM-DD'. */
export function todayInIndia(now: Date): string {
  const t = now.getTime();
  if (Number.isNaN(t)) throw new Error('Invalid Date');
  return new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The date of the 18th birthday; for 29 February births in a year with no 29 February it is 1 March. */
export function eighteenthBirthday(dob: string): string {
  const { y, m, d } = parseIso(dob);
  const year = y + 18;
  if (m === 2 && d === 29 && !isLeapYear(year)) return `${pad(year, 4)}-03-01`;
  return `${pad(year, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

/** True on the 18th birthday itself. Malformed dates throw. */
export function isEighteenOrOver(dob: string, today: string): boolean {
  const birthday = eighteenthBirthday(dob);
  parseIso(today);
  return today >= birthday; // ISO dates of equal shape compare correctly as strings
}

/** Under 18 needs the FS-4 parental step. Decided for a new profile only. */
export function consentKindForNewProfile(dob: string, today: string): 'parental' | 'managed_adult' {
  return isEighteenOrOver(dob, today) ? 'managed_adult' : 'parental';
}
