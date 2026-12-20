// STORY-100 AC3: check a typed date of birth before it is sent. No age rule lives here (under 18 is the server's decision, STORY-100 AC8).
// Errors are keys only; the typed text is never echoed.

export type DateOfBirthInput = { day: string; month: string; year: string };
export type DateOfBirthResult =
  | { ok: true; iso: string }
  | { ok: false; field: 'day' | 'month' | 'year' | 'date'; error: 'day' | 'month' | 'year' | 'not_a_date' | 'future' };

const isLeapYear = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y: number, m: number): number => (m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

/** `today` is 'YYYY-MM-DD' (todayInIndia()). Reports the first problem: day, month, year, real date, future. */
export function checkDateOfBirth(input: DateOfBirthInput, today: string): DateOfBirthResult {
  const day = input.day.trim();
  const month = input.month.trim();
  const year = input.year.trim();
  if (!/^\d{1,2}$/.test(day) || Number(day) < 1 || Number(day) > 31) return { ok: false, field: 'day', error: 'day' };
  if (!/^\d{1,2}$/.test(month) || Number(month) < 1 || Number(month) > 12) return { ok: false, field: 'month', error: 'month' };
  if (!/^\d{4}$/.test(year)) return { ok: false, field: 'year', error: 'year' };
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  if (d > daysInMonth(y, m)) return { ok: false, field: 'date', error: 'not_a_date' };
  const iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (iso > today) return { ok: false, field: 'date', error: 'future' };
  return { ok: true, iso };
}

/** Splits "12 3 1954", "12/3/1954", "12-3-1954", "12.3.1954". Extra parts land in the year so it fails the four-digit check. */
export function parseTypedDate(text: string): DateOfBirthInput {
  const parts = text.trim().split(/[\s/.-]+/);
  return { day: parts[0] ?? '', month: parts[1] ?? '', year: parts.slice(2).join(' ') };
}
