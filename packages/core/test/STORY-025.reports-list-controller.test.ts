// STORY-025 AC-5 (S5-B9, core): the Reports list controller and the value counts of a row, over a fake port. Synthetic ids and dates only.
import { describe, expect, it } from 'vitest';
import { createReportsList, valueCounts, valuesLine, type ReportDoc, type ReportsPort } from '../src/insights/index.ts';

const doc = (n: number, date: string | null): ReportDoc => ({
  id: `d${String(n).padStart(3, '0')}`, profileId: 'p1', uploadedBy: null, typeKey: 'lab_report', documentDate: date, createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}Z`,
  lab: null, doctor: null, notOptimised: false, handwritten: false, pageCount: 1, removedPageCount: 0, isPdf: true, deletedAt: null,
});
/** n reports newest first, two per year from 2026 down. */
const many = (n: number): ReportDoc[] => Array.from({ length: n }, (_, i) => doc(n - i, `${2026 - Math.floor(i / 2)}-06-01`));

function port(all: ReportDoc[], o: { failPage?: boolean } = {}): ReportsPort & { loads: number } {
  const p: ReportsPort & { loads: number } = {
    loads: 0,
    async page(i) {
      p.loads++;
      if (o.failPage) return { ok: false, offline: true };
      const start = i.after ? all.findIndex((d) => d.id === i.after!.id) + 1 : 0;
      const slice = all.slice(start, start + i.limit + 1);
      return { ok: true, docs: slice.slice(0, i.limit), hasMore: slice.length > i.limit };
    },
    async years() { return { ok: true, years: all.map((d) => d.documentDate?.slice(0, 4) ?? 'undated') }; },
    async values(ids) { return { ok: true, rows: ids.slice(0, 1).map((id) => ({ documentId: id, status: 'pending', flag: null, value: 1, refLow: null, refHigh: null })) }; },
  };
  return p;
}

describe('STORY-025 AC-5 the list controller', () => {
  it('STORY-025 AC-5 loads a first page of the page size, then older pages by the button only', async () => {
    const c = createReportsList(port(many(25)), 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    expect(c.state().status).toBe('ready');
    expect(c.state().rows).toHaveLength(10);
    expect(c.state().hasMore).toBe(true);
    expect(c.state().count).toMatchObject({ kind: 'range', older: 15 });
    await c.showOlder();
    await c.showOlder();
    expect(c.state().rows).toHaveLength(25);
    expect(c.state().count).toMatchObject({ kind: 'all', total: 25 });
    expect(c.state().hasMore).toBe(false);
  });
  it('STORY-025 AC-5 go to year loads up to that year and asks for focus on its heading', async () => {
    const c = createReportsList(port(many(25)), 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    await c.goToYear('2015');
    expect(c.state().groups.some((g) => g.year === '2015')).toBe(true);
    expect(c.state().focus.target).toEqual({ kind: 'year', year: '2015' });
  });
  it('STORY-025 AC-5 a failed older page keeps the loaded rows; a person switch empties the list at once', async () => {
    const good = port(many(25));
    const c = createReportsList(good, 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    const failing = { ...good, page: async () => ({ ok: false as const, offline: false }) };
    const d = createReportsList(failing, 10);
    await d.load({ profileIds: ['p1'], key: 'a' });
    expect(d.state().status).toBe('error');
    const p = c.load({ profileIds: ['p2'], key: 'b' });
    expect(c.state().rows).toEqual([]);
    expect(c.state().status).toBe('loading');
    await p;
  });
  it('STORY-025 AC-5 an empty person is "empty"; offline is "offline"', async () => {
    const e = createReportsList(port([]));
    await e.load({ profileIds: ['p1'], key: 'a' });
    expect(e.state().status).toBe('empty');
    const o = createReportsList(port(many(3), { failPage: true }));
    await o.load({ profileIds: ['p1'], key: 'a' });
    expect(o.state().status).toBe('offline');
  });
});

describe('STORY-025 AC-5 the value counts of a row and the values line', () => {
  const row = (status: string, flag: string | null = null, value: number | null = null, refLow: number | null = null, refHigh: number | null = null) => ({ documentId: 'd', status, flag, value, refLow, refHigh });
  it('STORY-025 AC-5 only checked values count as out of range; pending ones wait; rejected ones are never counted', () => {
    const c = valueCounts([row('confirmed', 'H'), row('auto_accepted', null, 9, 1, 5), row('confirmed', null, 3, 1, 5), row('pending', 'H'), row('rejected', 'H')]).get('d')!;
    expect(c).toMatchObject({ read: 4, checked: 3, waiting: 1, out: 2 });
  });
  it('STORY-025 AC-5 the five values lines', () => {
    expect(valuesLine({ read: 0, checked: 0, waiting: 0 }, true).key).toBe('noneReadPdf');
    expect(valuesLine({ read: 0, checked: 0, waiting: 0 }, false).key).toBe('notRead');
    expect(valuesLine({ read: 3, checked: 0, waiting: 3 }, true).key).toBe('readNoneChecked');
    expect(valuesLine({ read: 3, checked: 2, waiting: 1 }, true).key).toBe('someChecked');
    expect(valuesLine({ read: 3, checked: 3, waiting: 0 }, true).key).toBe('allChecked');
  });
});

describe('STORY-025 AC-5 coming Back and jumping to a year keep what is on screen', () => {
  it('STORY-025 AC-5 loading the same person again keeps every loaded page (Back from a report), a different person starts over', async () => {
    const c = createReportsList(port(many(25)), 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    await c.showOlder();
    expect(c.state().rows).toHaveLength(20);
    await c.load({ profileIds: ['p1'], key: 'a' });
    expect(c.state().rows).toHaveLength(20);
    expect(c.state().status).toBe('ready');
    await c.load({ profileIds: ['p2'], key: 'b' });
    expect(c.state().rows).toHaveLength(10);
  });
  it('STORY-025 AC-5 "Go to year" on a year that is already loaded takes no report away', async () => {
    const c = createReportsList(port(many(25)), 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    await c.showOlder();
    await c.showOlder();
    expect(c.state().rows).toHaveLength(25);
    await c.goToYear('2025');
    expect(c.state().rows).toHaveLength(25);
    expect(c.state().count).toMatchObject({ kind: 'all' });
    expect(c.state().focus.target).toEqual({ kind: 'year', year: '2025' });
  });
  it('STORY-025 AC-5 "Go to year" on an unloaded year stops at the end of that year, but never cuts below what was already shown', async () => {
    const c = createReportsList(port(many(25)), 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    await c.goToYear('2019');
    const years = c.state().groups.map((g) => g.year);
    expect(years.at(-1)).toBe('2019');
    expect(c.state().rows.length).toBeGreaterThanOrEqual(10);
    expect(c.state().hasMore).toBe(true);
  });
});

describe('STORY-025 AC-5 a forced load reads the reports again', () => {
  it('STORY-025 AC-5 a report added meanwhile shows on a forced load, and is not on a kept (not forced) one', async () => {
    const all = many(5);
    const c = createReportsList(port(all), 10);
    await c.load({ profileIds: ['p1'], key: 'a' });
    expect(c.state().rows).toHaveLength(5);
    all.unshift(doc(99, '2026-12-01'));
    await c.load({ profileIds: ['p1'], key: 'a' }, false);
    expect(c.state().rows).toHaveLength(5);
    await c.load({ profileIds: ['p1'], key: 'a' }, true);
    expect(c.state().rows).toHaveLength(6);
  });
});
