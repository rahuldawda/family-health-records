// STORY-025 AC-4 (core): "Go to year" chosen again while older reports are still loading: the last choice wins. Synthetic ids and dates only.
import { describe, expect, it } from 'vitest';
import { createReportsList, type ReportDoc, type ReportsPort } from '../src/insights/index.ts';

const doc = (n: number, date: string): ReportDoc => ({
  id: `d${String(n).padStart(3, '0')}`, profileId: 'p1', uploadedBy: null, typeKey: 'lab_report', documentDate: date, createdAt: '2026-01-01T00:00:00Z',
  lab: null, doctor: null, notOptimised: false, handwritten: false, pageCount: 1, removedPageCount: 0, isPdf: true, deletedAt: null,
});
/** 40 reports newest first, two per year from 2026 down to 2007. */
const all = Array.from({ length: 40 }, (_, i) => doc(40 - i, `${2026 - Math.floor(i / 2)}-06-01`));
const port: ReportsPort = {
  async page(i) {
    await new Promise((done) => setTimeout(done, 1));
    const start = i.after ? all.findIndex((d) => d.id === i.after!.id) + 1 : 0;
    return { ok: true, docs: all.slice(start, start + i.limit), hasMore: start + i.limit < all.length };
  },
  async years() { return { ok: true, years: all.map((d) => d.documentDate!.slice(0, 4)) }; },
  async values() { return { ok: true, rows: [] }; },
};
async function list() { const c = createReportsList(port, 5); await c.load({ profileIds: ['p1'], key: 'a' }); return c; }

describe('STORY-025 AC-4 two quick "Go to year" choices', () => {
  for (const [first, second] of [['2008', '2016'], ['2016', '2008'], ['2008', '2026']] as const) {
    it(`STORY-025 AC-4 ${first} then ${second}: focus goes to ${second}, once`, async () => {
      const c = await list();
      const seq = c.state().focus.seq;
      await Promise.all([c.goToYear(first), c.goToYear(second)]);
      expect(c.state().focus).toEqual({ seq: seq + 1, target: { kind: 'year', year: second } });
      expect(c.state().groups.some((g) => g.year === second)).toBe(true);
    });
  }
  it('STORY-025 AC-4 2016 then 2008: the list ends at the year chosen last', async () => {
    const c = await list();
    await Promise.all([c.goToYear('2016'), c.goToYear('2008')]);
    expect(c.state().groups.at(-1)!.year).toBe('2008');
  });
  it('STORY-025 AC-4 a choice made while "Show older reports" is loading is not lost', async () => {
    const c = await list();
    await Promise.all([c.showOlder(), c.goToYear('2012')]);
    expect(c.state().focus.target).toEqual({ kind: 'year', year: '2012' });
  });
});
