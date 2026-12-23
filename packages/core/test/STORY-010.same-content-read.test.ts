// STORY-010 (security S5-A9 4.5): the saved reports of one person are read by profile_id only, to the end of every page, within 10 seconds for the whole check. Synthetic ids and values.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const doc = (i: number) => ({ id: `d${i}`, doc_date: '2026-06-14', lab_or_hospital: 'City Lab' });
const value = (d: string, n: number) => ({ document_id: d, marker_code: 'LDL_C', value_normalised: n });
function api(docs: unknown[], values: unknown[], cap = 1000, fail?: string) {
  const urls: string[] = [];
  const fetch = vi.fn(async (url: string) => {
    urls.push(url);
    const u = new URL(url); const table = u.pathname.split('/').pop()!;
    const rows = table === 'documents' ? docs : values;
    const from = Number(u.searchParams.get('offset'));
    return new Response(JSON.stringify(rows.slice(from, from + Math.min(cap, Number(u.searchParams.get('limit'))))), { status: fail === table ? 500 : 200 });
  });
  return { api: createFamilyApi({ url: 'https://x.example.test', publishableKey: 'k', fetchFn: fetch as never }), urls };
}
afterEach(() => { vi.useRealTimers(); });

describe('STORY-010 the read of the chosen person\'s saved reports', () => {
  it('STORY-010 gives each live report its date, lab and values', async () => {
    const t = api([doc(1), doc(2)], [value('d1', 162), value('d2', 48), value('gone', 1)]);
    expect(await t.api.findSameContentReports('tok', 'p-1')).toEqual({ ok: true, reports: [
      { date: '2026-06-14', lab: 'City Lab', values: [{ markerCode: 'LDL_C', normalised: 162 }] },
      { date: '2026-06-14', lab: 'City Lab', values: [{ markerCode: 'LDL_C', normalised: 48 }] },
    ] });
  });
  it('STORY-010 the address names the person only: no date, lab or value, any status, live reports', async () => {
    const t = api([doc(1)], [value('d1', 162)]);
    await t.api.findSameContentReports('tok', 'p-1');
    for (const url of t.urls) {
      expect(url).toContain('profile_id=eq.p-1');
      expect(decodeURIComponent(url)).not.toMatch(/2026|City|162|verification_status|doc_date=|lab_or_hospital=/);
    }
    expect(t.urls.find((u) => u.includes('/documents?'))).toMatch(/status=eq\.ready.*deleted_at=is\.null/);
  });
  it('STORY-010 pages to the end, also when the server gives fewer rows than asked', async () => {
    const t = api([doc(1)], Array.from({ length: 25 }, (_, i) => value('d1', i)), 10);
    const r = await t.api.findSameContentReports('tok', 'p-1');
    expect(r.ok && r.reports[0]!.values).toHaveLength(25);
  });
  it.each(['documents', 'lab_values'])('STORY-010 a failed read of %s fails the check', async (table) => {
    expect(await api([doc(1)], [], 1000, table).api.findSameContentReports('tok', 'p-1')).toEqual({ ok: false });
  });
  it('STORY-010 the whole check ends after 10 seconds', async () => {
    vi.useFakeTimers();
    const a = createFamilyApi({ url: 'https://x.example.test', publishableKey: 'k', fetchFn: (() => new Promise(() => {})) as never });
    let done: unknown = null;
    void a.findSameContentReports('tok', 'p-1').then((r) => { done = r; });
    await vi.advanceTimersByTimeAsync(9_999);
    expect(done).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toEqual({ ok: false });
  });
});
