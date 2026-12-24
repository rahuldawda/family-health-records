// STORY-025 AC-5, security review of #113 (L1): the list kept for Back is checked against the server again, and what the server no longer allows is dropped. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';
import { createReportsList, type ReportsPort } from '../src/insights/reports-list.ts';
import { reportsPort } from '../src/insights/reports-port.ts';
import type { ReportDoc } from '../src/insights/report-doc.ts';

const doc = (id: string, date: string) => ({ id, profileId: 'p1', uploadedBy: null, typeKey: 'lab_report', documentDate: date, lab: null, doctor: null, createdAt: `${date}T00:00:00Z` }) as unknown as ReportDoc;
const ALL = [doc('a', '2026-05-01'), doc('b', '2026-04-01'), doc('c', '2026-03-01'), doc('d', '2026-02-01'), doc('e', '2026-01-01')];
const scope = { profileIds: ['p1'], key: 'person:p1' };

function world() {
  const w = { docs: [...ALL], member: true, fail: null as null | { offline: boolean; refused?: true } };
  const port: ReportsPort = {
    page: vi.fn(async (i) => { if (w.fail) return { ok: false as const, ...w.fail }; const from = i.after ? w.docs.findIndex((d) => d.id === i.after!.id) + 1 : 0; return { ok: true as const, docs: w.docs.slice(from, from + i.limit), hasMore: w.docs.length > from + i.limit }; }),
    years: async () => (w.fail ? { ok: false, ...w.fail } : { ok: true, years: w.docs.map(() => '2026') }),
    values: async () => ({ ok: true, rows: [] }),
    member: async () => (w.fail ? { ok: false, ...w.fail } : { ok: true, member: w.member }),
  };
  return { w, port };
}
/** Two pages of two loaded, then the person comes Back. */
async function kept() {
  const { w, port } = world();
  const list = createReportsList(port, 2);
  await list.load(scope);
  await list.showOlder();
  const back = async () => { await list.load(scope); await new Promise((r) => setTimeout(r, 0)); };
  const ids = () => list.state().rows.map((r) => r.id);
  return { w, list, back, ids };
}

describe('STORY-025 AC-5 the kept list after Back', () => {
  it('STORY-025 AC-5 a report the first page no longer returns is dropped; the pages already loaded stay', async () => {
    const t = await kept();
    t.w.docs = ALL.filter((d) => d.id !== 'a');
    await t.back();
    expect(t.ids()).toEqual(['b', 'c', 'd']);
    expect(t.list.state().status).toBe('ready');
  });
  it('STORY-025 AC-5 a report on an older page that the server no longer returns is dropped too, and nothing not yet shown is added', async () => {
    const t = await kept();
    t.w.docs = ALL.filter((d) => d.id !== 'd');
    await t.back();
    expect(t.ids()).toEqual(['a', 'b', 'c']);
    expect(t.list.state().status).toBe('ready');
    expect(t.list.state().hasMore).toBe(true);
  });
  it('STORY-025 AC-5 a kept row pushed past what was read again (a newer report arrived) comes back with "Show older reports"', async () => {
    const t = await kept();
    t.w.docs = [doc('z', '2026-06-01'), ...ALL];
    await t.back();
    expect(t.ids()).toEqual(['a', 'b', 'c']);
    await t.list.showOlder();
    expect(t.ids()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('STORY-025 AC-5 nothing left to read (removed from the family by the server\'s rules): the list is empty', async () => {
    const t = await kept();
    t.w.docs = [];
    await t.back();
    expect(t.ids()).toEqual([]);
    expect(t.list.state().status).toBe('empty');
  });
  it('STORY-025 AC-5 no membership any more: no rows, the error', async () => {
    const t = await kept();
    t.w.member = false;
    await t.back();
    expect(t.ids()).toEqual([]);
    expect(t.list.state().status).toBe('error');
  });
  it('STORY-025 AC-5 a refusal (401, 403): no rows, the error', async () => {
    const t = await kept();
    t.w.fail = { offline: false, refused: true };
    await t.back();
    expect(t.ids()).toEqual([]);
    expect(t.list.state().status).toBe('error');
  });
  it.each([{ offline: true }, { offline: false }])('STORY-025 AC-5 no connection or a server fault keeps what is drawn (offline %o)', async (fail) => {
    const t = await kept();
    t.w.fail = fail;
    await t.back();
    expect(t.ids()).toEqual(['a', 'b', 'c', 'd']);
    expect(t.list.state().status).toBe('ready');
  });
  it('STORY-025 AC-5 a report whose screen said it is gone is dropped, wherever it is in the list', async () => {
    const t = await kept();
    t.list.drop('d');
    expect(t.ids()).toEqual(['a', 'b', 'c']);
  });
});

describe('STORY-025 AC-5 which answers count as a refusal', () => {
  it.each([[401, true], [403, true], [500, false], [503, false]])('STORY-025 AC-5 HTTP %i: refused %s', async (status, refused) => {
    const fetchFn = (async () => new Response('{}', { status })) as unknown as typeof fetch;
    const port = reportsPort(createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn }), async () => `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`);
    for (const r of [await port.page({ profileIds: ['p1'], limit: 2 }), await port.years({ profileIds: ['p1'] }), await port.member!()]) {
      expect(r.ok).toBe(false);
      expect(!r.ok && !!r.refused).toBe(refused);
    }
  });
});
