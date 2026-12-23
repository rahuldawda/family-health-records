import { describe, expect, it } from 'vitest';
import { createSummaryApi } from '../src/insights/summary-api.ts';

const PERSON = '11111111-2222-4333-8444-555555555555';
function api(counts: unknown, status = 200) {
  const calls: Array<{ url: string; method: string; body: string | null }> = [];
  const fetchFn = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : null });
    return url.includes('/rpc/trends_counts') ? new Response(JSON.stringify(counts), { status }) : new Response('[]', { status: 200 });
  };
  return { calls, s: createSummaryApi({ url: 'http://api.test', publishableKey: 'k', fetchFn }) };
}
describe('STORY-028 AC-7 the waiting count comes from trends_counts', () => {
  it('STORY-028 AC-7 pending_count is summed, report_count is read, both by POST with the person in the body; no GET of lab_values or documents is made', async () => {
    const { calls, s } = api([{ marker_code: 'LDL_C', confirmed_count: 1, unverified_count: 0, pending_count: 2, report_count: 4 }, { marker_code: 'TG', confirmed_count: 0, unverified_count: 0, pending_count: 3, report_count: 4 }]);
    expect(await s.read('t', PERSON)).toMatchObject({ ok: true, pending: 5, reports: 4 });
    expect(calls.filter((c) => c.method === 'GET')).toEqual([]);
    const c = calls.find((x) => x.url.includes('/rpc/trends_counts'))!;
    expect(c.method).toBe('POST');
    expect(c.url).not.toContain(PERSON);
    expect(JSON.parse(c.body!)).toEqual({ p_profile: PERSON });
  });
  it('STORY-028 AC-7 a failed count is a failure, never zero waiting', async () => {
    expect(await api({}, 500).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'failed' });
  });
});
