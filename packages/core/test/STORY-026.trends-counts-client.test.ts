// STORY-026 (S5-B7, core): the waiting count is read with POST only, the profile in the body, the sum of pending_count and nothing else; no `cache` option (React Native adds `_=` with one).
import { describe, expect, it } from 'vitest';
import { createDocumentInfoApi } from '../src/insights/document-info.ts';

const ID = '7e000000-0000-4000-8000-000000000001';
const make = (body: unknown, ok = true) => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const api = createDocumentInfoApi({ url: 'https://x.example/', publishableKey: 'k', fetchFn: async (u, init) => { calls.push({ url: String(u), init: init ?? {} }); return new Response(JSON.stringify(body), { status: ok ? 200 : 500 }); } });
  return { api, calls };
};

describe('STORY-026 waiting count client', () => {
  it('STORY-026 is a POST to rpc/trends_counts with the profile in the body, no query string and no cache option', async () => {
    const { api, calls } = make([]);
    await api.waitingCount('tok', ID);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe('POST');
    expect(calls[0]!.url).toBe('https://x.example/rest/v1/rpc/trends_counts');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ p_profile: ID });
    expect('cache' in calls[0]!.init).toBe(false);
    expect(calls[0]!.url).not.toContain(ID);
  });
  it('STORY-026 the waiting number is the sum of pending_count over every row, the null-marker row included', async () => {
    const { api } = make([{ marker_code: 'LDL_C', confirmed_count: 4, unverified_count: 1, pending_count: 2, report_count: 5 }, { marker_code: null, confirmed_count: 0, unverified_count: 0, pending_count: 1, report_count: 5 }]);
    expect(await api.waitingCount('tok', ID)).toEqual({ ok: true, waiting: 3, reports: 5 });
  });
  it('STORY-026 reports with no counted value: one null-marker row gives zero waiting and the report count; the Trends tab makes no GET to /rest/v1', async () => {
    const { api, calls } = make([{ marker_code: null, confirmed_count: 0, unverified_count: 0, pending_count: 0, report_count: 2 }]);
    expect(await api.waitingCount('tok', ID)).toEqual({ ok: true, waiting: 0, reports: 2 });
    expect(calls.every((c) => c.init.method === 'POST')).toBe(true);
  });
  it('STORY-026 no rows is zero; a failure or a bad id is a failure, never a made-up number', async () => {
    expect(await make([]).api.waitingCount('tok', ID)).toEqual({ ok: true, waiting: 0, reports: 0 });
    expect(await make({}, false).api.waitingCount('tok', ID)).toEqual({ ok: false, code: 'failed' });
    expect(await make([]).api.waitingCount('tok', 'not-an-id')).toEqual({ ok: false, code: 'failed' });
  });
});
