// STORY-108 AC14, design contract S5-A12 section 2: the lines of the saved screen for each case, one rule for both apps.
import { describe, expect, it } from 'vitest';
import type { ValuesOutcome } from '../src/extraction/upload-job.ts';
import { valueLines } from '../src/extraction/value-lines.ts';

const v = (o: Partial<ValuesOutcome> = {}): ValuesOutcome => ({ state: 'saved', count: 3, toCheck: 0, unreadPages: 0, unreadRows: 0, dated: true, ...o });
const kinds = (o: Partial<ValuesOutcome> = {}) => valueLines({ kind: 'made_smaller', hasText: true, values: v(o) }).map((l) => l.kind);

describe('STORY-108 AC14 the lines of the saved screen', () => {
  it('STORY-108 AC14 dated: all, some and none accepted', () => {
    expect(kinds()).toEqual(['read', 'allInTrends']);
    expect(valueLines({ kind: 'made_smaller', values: v({ toCheck: 1 }) })).toEqual([{ kind: 'read', count: 3 }, { kind: 'someInTrends', count: 2 }, { kind: 'waiting', count: 1, trends: true }]);
    expect(valueLines({ kind: 'made_smaller', values: v({ toCheck: 3 }) })).toEqual([{ kind: 'read', count: 3 }, { kind: 'waiting', count: 3, trends: true }]);
  });
  it('STORY-108 AC14 a report without a date never says "in Trends"', () => {
    expect(kinds({ dated: false })).toEqual(['read', 'noDate']);
    expect(valueLines({ kind: 'made_smaller', values: v({ dated: false, toCheck: 1 }) }).slice(1)).toEqual([{ kind: 'noDate' }, { kind: 'waiting', count: 1, trends: false }]);
  });
  it('STORY-108 AC6 unread pages and rows follow, then the person\'s own copy once', () => {
    expect(kinds({ unreadPages: 1, unreadRows: 2 })).toEqual(['read', 'allInTrends', 'pagesUnread', 'rowsUnread', 'ownCopy']);
    // no test values found, but a page was not read; a report whose every row was left out is 'unreadable' and says only that (design, 23 Dec)
    expect(kinds({ state: 'none', count: 0, unreadPages: 1 })).toEqual(['none', 'pagesUnread']);
  });
  it('STORY-108 AC7 AC12 AC13 one line each, and never a zero count', () => {
    for (const [state, kind] of [['unreadable', 'unreadable'], ['not_saved', 'notSaved'], ['not_read', 'notRead'], ['none', 'none']] as const) expect(kinds({ state, count: 0 })).toEqual([kind]);
  });
  it('STORY-108 AC13 without an outcome: a photo and a file with no text say they were not read, anything else says nothing', () => {
    expect(valueLines({ kind: 'photo' })).toEqual([{ kind: 'notRead' }]);
    expect(valueLines({ kind: 'made_smaller', hasText: false })).toEqual([{ kind: 'notRead' }]);
    expect(valueLines({ kind: 'made_smaller', hasText: true })).toEqual([]);
  });
});
