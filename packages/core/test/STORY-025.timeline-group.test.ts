// STORY-025 AC-1, AC-2, AC-3 (S5-B9, core): the timeline grouping as a pure function. Plan: docs/testing/s5/S5-B9.md (RC-1 to RC-3, RC-9). Contract: docs/design/contracts/S5-B9.md section 0 (Order).
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/timeline.ts
//   type Doc = { id: string; documentDate: string | null /* 'YYYY-MM-DD' */; createdAt: string /* ISO */ }
//   groupTimeline(docs: Doc[]) -> Array<{ year: string /* '2026' or 'undated' */; docs: Doc[] }>   // years newest first; inside a year newest date first, same date: later createdAt first, then id descending; 'undated' last
//   countLine(o: { loadedYears: string[]; olderCount: number; total: number }) -> { kind: 'range' | 'one' | 'all'; from?: string; to?: string; older: number; total: number }
//   yearOptions(groups) -> string[]                 // every group, in list order, 'undated' last
//   PAGE_SIZE: number                               // read from config (50, contract question 1); never typed in a UI file
// The date is a date-only string and never a Date (time zones): run under three zones (TZ=America/Los_Angeles, Pacific/Auckland, Asia/Kolkata) in CI.
import { describe, expect, it } from 'vitest';
import { PAGE_SIZE, countLine, groupTimeline, yearOptions } from '../src/insights/timeline.ts';

const doc = (id: string, documentDate: string | null, createdAt = '2026-01-01T10:00:00Z') => ({ id, documentDate, createdAt });
const ids = (g: { docs: { id: string }[] }) => g.docs.map((d) => d.id);
const shuffle = <T,>(a: T[], seed: number) => { const r = [...a]; let s = seed; for (let i = r.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [r[i], r[j]] = [r[j]!, r[i]!]; } return r; };

describe('STORY-025 AC-1 groups newest year first, newest date first inside a year', () => {
  const story = [doc('a', '2016-03-01'), doc('b', '2024-07-10'), doc('c', '2024-01-05'), doc('d', '2019-11-20')];
  it('STORY-025 AC-1 documents dated 2016-03-01, 2024-07-10, 2024-01-05 and 2019-11-20 group as 2024 (2024-07-10, 2024-01-05), 2019, 2016', () => {
    const g = groupTimeline(story);
    expect(g.map((x) => x.year)).toEqual(['2024', '2019', '2016']);
    expect(ids(g[0]!)).toEqual(['b', 'c']);
    expect(ids(g[1]!)).toEqual(['d']);
    expect(ids(g[2]!)).toEqual(['a']);
  });
  it('STORY-025 AC-1 the order does not depend on the order the rows arrive in', () => {
    const want = JSON.stringify(groupTimeline(story));
    for (const seed of [1, 2, 3]) expect(JSON.stringify(groupTimeline(shuffle(story, seed)))).toBe(want);
  });
  it('STORY-025 AC-1 the year is the year of the date as written: 2024-12-31 and 2025-01-01 stay in their own years, in any time zone', () => {
    const g = groupTimeline([doc('x', '2024-12-31'), doc('y', '2025-01-01')]);
    expect(g.map((x) => x.year)).toEqual(['2025', '2024']);
  });
  it('STORY-025 AC-1 one heading per year: a year is one group however many rows it holds', () => {
    const g = groupTimeline(Array.from({ length: 120 }, (_, i) => doc(`r${i}`, '2025-06-01', `2026-02-01T00:00:${String(i % 60).padStart(2, '0')}Z`)));
    expect(g).toHaveLength(1);
    expect(g[0]!.docs).toHaveLength(120);
  });
});

describe('STORY-025 AC-2 the same date: the later-added report first', () => {
  it('STORY-025 AC-2 two documents with the same date: the later-added one is first', () => {
    const g = groupTimeline([doc('early', '2019-11-20', '2026-01-04T10:00:00Z'), doc('late', '2019-11-20', '2026-01-05T10:00:00Z')]);
    expect(ids(g[0]!)).toEqual(['late', 'early']);
  });
  it('STORY-025 AC-2 same date and the same instant: ordered by id, descending, always the same way', () => {
    const rows = [doc('a1', '2019-11-20'), doc('a3', '2019-11-20'), doc('a2', '2019-11-20')];
    for (const seed of [1, 2, 3, 4]) expect(ids(groupTimeline(shuffle(rows, seed))[0]!)).toEqual(['a3', 'a2', 'a1']);
  });
  it('STORY-025 AC-2 the date wins over the time added: an older date added later stays below a newer date added earlier', () => {
    const g = groupTimeline([doc('newDateOldAdd', '2024-07-10', '2026-01-01T00:00:00Z'), doc('oldDateNewAdd', '2024-01-05', '2026-12-01T00:00:00Z')]);
    expect(ids(g[0]!)).toEqual(['newDateOldAdd', 'oldDateNewAdd']);
  });
});

describe('STORY-025 AC-3 no date of report: an "Undated" group after every year', () => {
  it('STORY-025 AC-3 a document with no date is in the group "undated", after all years', () => {
    const g = groupTimeline([doc('n', null), doc('a', '2010-01-01'), doc('b', '2026-12-31')]);
    expect(g.map((x) => x.year)).toEqual(['2026', '2010', 'undated']);
    expect(ids(g[2]!)).toEqual(['n']);
  });
  it('STORY-025 AC-3 two undated documents: the later-added first; a list with only undated documents still shows the group', () => {
    const g = groupTimeline([doc('u1', null, '2026-01-01T00:00:00Z'), doc('u2', null, '2026-02-01T00:00:00Z')]);
    expect(g.map((x) => x.year)).toEqual(['undated']);
    expect(ids(g[0]!)).toEqual(['u2', 'u1']);
  });
  it('STORY-025 AC-3 an empty list gives no group at all', () => {
    expect(groupTimeline([])).toEqual([]);
  });
});

describe('STORY-025 paging, the count line and the year choices (contract questions 1, 3, 4)', () => {
  it('STORY-025 AC-5 the page unit is read from config and is 50', () => {
    expect(PAGE_SIZE).toBe(50);
  });
  it('STORY-025 AC-5 "Showing 2026 to 2022. 31 older reports": the data of the line (range kind, both ends, older count)', () => {
    expect(countLine({ loadedYears: ['2026', '2025', '2024', '2023', '2022'], olderCount: 31, total: 120 })).toMatchObject({ kind: 'range', from: '2026', to: '2022', older: 31 });
  });
  it('STORY-025 AC-5 one year loaded: kind one; everything loaded: kind all with the total', () => {
    expect(countLine({ loadedYears: ['2026'], olderCount: 31, total: 40 })).toMatchObject({ kind: 'one', from: '2026', older: 31 });
    expect(countLine({ loadedYears: ['2026', 'undated'], olderCount: 0, total: 120 })).toMatchObject({ kind: 'all', total: 120 });
  });
  it('STORY-025 AC-5 year choices list every group in list order, "undated" last, also groups not loaded yet', () => {
    const g = groupTimeline([doc('a', '2016-03-01'), doc('n', null), doc('b', '2024-07-10')]);
    expect(yearOptions(g)).toEqual(['2024', '2016', 'undated']);
  });
});
