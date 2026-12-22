// STORY-028 AC-7 (S5-B8, core): the one read of the Home summary and what it sends. Plan: docs/testing/s5/S5-B8.md (SC-18). Module under test (the builder's API): packages/core/src/insights/summary-api.ts
//   createSummaryApi({ url, publishableKey, fetchFn }).read(token, personId) -> { ok: true, rows, pending, reports } | { ok: false, code: 'offline' | 'failed' | 'forbidden' }
// Privacy rules: values come only by POST rpc/chart_values (the profile id in the body); the waiting and report counts come only by POST rpc/trends_counts (S5-B7: pending values of ready, not trashed
// reports; the profile id in the body). No GET of lab_values or documents is made, so no address holds a marker code, a value, a date or a profile id; nothing is sent with a cookie or a referrer;
// a pending value is counted and never returned.
import { describe, expect, it } from 'vitest';
import { createSummaryApi } from '../src/insights/summary-api.ts';
import { row } from './helpers/summary-rows.ts';

const PERSON = '11111111-2222-4333-8444-555555555555';
interface Call { url: string; method: string; body: string | null; init: RequestInit }
function api(handlers: { chart?: () => Response | Promise<Response>; counts?: () => Response | Promise<Response> } = {}) {
  const calls: Call[] = [];
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const fetchFn = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : null, init: init ?? {} });
    if (url.includes('/rpc/chart_values')) return (handlers.chart ?? (() => json([])))();
    if (url.includes('/rpc/trends_counts')) return (handlers.counts ?? (() => json([])))();
    return json({}, 404);
  };
  return { calls, s: createSummaryApi({ url: 'http://api.test/', publishableKey: 'pk', fetchFn }) };
}

describe('STORY-028 the summary read', () => {
  it('STORY-028 the values come by POST to rpc/chart_values with the person in the body and every marker (null), never in the address', async () => {
    const { calls, s } = api();
    await s.read('tok', PERSON);
    const rpc = calls.filter((c) => c.url.includes('/rpc/chart_values'));
    expect(rpc).toHaveLength(1);
    expect(rpc[0]!.method).toBe('POST');
    expect(rpc[0]!.url).toBe('http://api.test/rest/v1/rpc/chart_values');
    expect(JSON.parse(rpc[0]!.body!)).toEqual({ p_profile: PERSON, p_markers: null });
  });
  it('STORY-028 no request has the profile id, a marker code, a value or a date in its address; no cookie, no referrer, the key and token only in headers, and every request is a POST of an rpc', async () => {
    const { calls, s } = api();
    await s.read('tok-secret', PERSON);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const c of calls) {
      expect(c.url, c.url).not.toContain(PERSON);
      expect(c.url).not.toMatch(/marker|value_|taken_on|\d{4}-\d{2}-\d{2}|tok-secret|lab_values|documents/);
      expect(c.init.credentials).toBe('omit');
      expect(c.init.referrerPolicy).toBe('no-referrer');
      expect(c.method).toBe('POST');
      expect(c.url).toContain('/rpc/');
    }
  });
  it('STORY-028 AC-7 the waiting count is the sum of pending_count and the report count is report_count, from trends_counts, with the person in the body; pending values are never returned as rows', async () => {
    const { calls, s } = api({
      chart: () => new Response(JSON.stringify([row({ id: 'a1' })]), { status: 200 }),
      counts: () => new Response(JSON.stringify([
        { marker_code: 'LDL_C', confirmed_count: 1, unverified_count: 0, pending_count: 2, report_count: 3 },
        { marker_code: 'TG', confirmed_count: 0, unverified_count: 1, pending_count: 1, report_count: 3 },
      ]), { status: 200 }),
    });
    const r = await s.read('t', PERSON);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.pending).toBe(3); expect(r.reports).toBe(3); expect(r.rows).toHaveLength(1); }
    const c = calls.find((x) => x.url.includes('/rpc/trends_counts'))!;
    expect(JSON.parse(c.body!)).toEqual({ p_profile: PERSON });
  });
  it('STORY-028 a failed or refused values read is failed or forbidden, a network failure is offline, and a failed count is a failure (never "no values waiting")', async () => {
    expect(await api({ chart: () => new Response('{}', { status: 500 }) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'failed' });
    expect(await api({ chart: () => new Response('{}', { status: 403 }) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await api({ chart: () => Promise.reject(new TypeError('network')) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'offline' });
    expect(await api({ counts: () => new Response('{}', { status: 500 }) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'failed' });
    expect(await api({ counts: () => Promise.reject(new TypeError('network')) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'offline' });
  });
});
