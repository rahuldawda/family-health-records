// S5-B9 (STORY-025 AC1 to AC3): the Reports timeline. Pure: no network, no clock, no time zone. The year of a report is the year of the date of report as written
// ('YYYY-MM-DD'), never a Date object, so it cannot shift. Order: year groups newest first; inside a year the newest date of report first; the same date: the
// later-added report first; the same instant: the larger id first (so the order is total and the same on every device); reports with no date: the group "undated", last.
// Trashed reports are never here: the read leaves them out (`deleted_at is null`).

/** The page size of the list (contract question 1): a config value, never a number in a screen. */
export const PAGE_SIZE = 50;

export const UNDATED = 'undated';

/** What the order needs from a report. Anything else a screen keeps rides along. */
export interface TimelineDoc { id: string; documentDate: string | null; createdAt: string }
export interface YearGroup<T extends TimelineDoc = TimelineDoc> { year: string; docs: T[] }

const DATE = /^(\d{4})-\d{2}-\d{2}/;
/** The group key of a date of report: its four-digit year as written, or 'undated'. */
export const yearOf = (documentDate: string | null): string => (documentDate ? DATE.exec(documentDate)?.[1] ?? UNDATED : UNDATED);

const instant = (iso: string): number => { const n = Date.parse(iso); return Number.isNaN(n) ? 0 : n; };
const cmpDesc = (a: string, b: string): number => (a < b ? 1 : a > b ? -1 : 0);

/** The one order of the list (newest first); a total order, so a page edge never skips or repeats a report. */
export function compareTimeline(a: TimelineDoc, b: TimelineDoc): number {
  const da = a.documentDate ? a.documentDate.slice(0, 10) : null;
  const db = b.documentDate ? b.documentDate.slice(0, 10) : null;
  if (da !== db) { if (da === null) return 1; if (db === null) return -1; return cmpDesc(da, db); }
  const ia = instant(a.createdAt); const ib = instant(b.createdAt);
  if (ia !== ib) return ib - ia;
  // The same millisecond: the text of the stamp keeps the microseconds the server gave, then the id settles it.
  return cmpDesc(a.createdAt, b.createdAt) || cmpDesc(a.id, b.id);
}

/** Year groups, newest year first, 'undated' last; inside a group in `compareTimeline` order. The order the rows arrive in does not matter. */
export function groupTimeline<T extends TimelineDoc>(docs: readonly T[]): YearGroup<T>[] {
  const sorted = [...docs].sort(compareTimeline);
  const groups: YearGroup<T>[] = [];
  for (const d of sorted) {
    const year = yearOf(d.documentDate);
    const last = groups[groups.length - 1];
    if (last && last.year === year) last.docs.push(d); else groups.push({ year, docs: [d] });
  }
  return groups;
}

/** The first `pageSize` reports of the ordered groups, regrouped: a page that ends inside a year leaves that year as a group with fewer reports (one heading per year). */
export function pageWindow<T extends TimelineDoc>(groups: readonly YearGroup<T>[], pageSize: number = PAGE_SIZE): YearGroup<T>[] {
  const out: YearGroup<T>[] = [];
  let left = Math.max(0, Math.floor(pageSize));
  for (const g of groups) {
    if (left <= 0) break;
    const take = g.docs.slice(0, left);
    if (take.length > 0) out.push({ year: g.year, docs: take });
    left -= take.length;
  }
  return out;
}

/** What the count line says (the screen picks the words): "Showing 2026 to 2022. 31 older reports", "Showing 2026. 31 older reports" or "Showing all 120 reports." */
export interface CountLine { kind: 'range' | 'one' | 'all'; from?: string; to?: string; older: number; total: number }

/** `loadedYears` is the year of each loaded group, newest first; `olderCount` is how many reports are not loaded yet; `total` is every report of the person. */
export function countLine(o: { loadedYears: readonly string[]; olderCount: number; total: number }): CountLine {
  const older = Math.max(0, Math.floor(o.olderCount));
  if (older === 0) return { kind: 'all', older: 0, total: o.total };
  const from = o.loadedYears[0] ?? UNDATED;
  const to = o.loadedYears[o.loadedYears.length - 1] ?? from;
  return from === to ? { kind: 'one', from, older, total: o.total } : { kind: 'range', from, to, older, total: o.total };
}

/** Every group the person has, newest first, 'undated' last, from the years of all their reports (the ones not loaded yet too). `years` may hold one entry per report. */
export function yearOptions(years: readonly string[] | readonly YearGroup[]): string[] {
  const seen = new Set<string>();
  for (const y of years) seen.add(typeof y === 'string' ? y : y.year);
  const dated = [...seen].filter((y) => y !== UNDATED).sort(cmpDesc);
  return seen.has(UNDATED) ? [...dated, UNDATED] : dated;
}

/** How many reports there are in each group (from the year index read), as the year options and the count of older reports need. */
export function yearCounts(years: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const y of years) m.set(y, (m.get(y) ?? 0) + 1);
  return m;
}

/** True when the loaded list already includes the group `year` completely or begins it: the loaded groups reach that year or an older one. */
export function reachesYear(loaded: readonly YearGroup[], year: string, options: readonly string[]): boolean {
  if (loaded.some((g) => g.year === year)) return true;
  const last = loaded[loaded.length - 1];
  return !!last && options.indexOf(last.year) > options.indexOf(year) && options.indexOf(year) >= 0;
}

/** The keyset cursor of the next page: the sort key of the last report loaded. */
export interface TimelineCursor { documentDate: string | null; createdAt: string; id: string }
export const cursorOf = (d: TimelineDoc): TimelineCursor => ({ documentDate: d.documentDate, createdAt: d.createdAt, id: d.id });

/**
 * The PostgREST `or` filter that selects the reports after `c` in list order (doc_date desc nulls last, created_at desc, id desc). Every part is a date, a time stamp or an id
 * the server gave; none is typed by a person, and no health text goes into the address.
 */
export function afterCursorFilter(c: TimelineCursor): string {
  const later = `created_at.lt.${c.createdAt},and(created_at.eq.${c.createdAt},id.lt.${c.id})`;
  if (c.documentDate === null) return `or=(and(doc_date.is.null,or(${later})))`;
  return `or=(doc_date.lt.${c.documentDate},doc_date.is.null,and(doc_date.eq.${c.documentDate},or(${later})))`;
}
