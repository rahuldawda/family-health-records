// STORY-028 AC-7 (S5-B8, core): the one read of the Home summary and what it sends. Plan: docs/testing/s5/S5-B8.md (SC-18). Module under test (the builder's API): packages/core/src/insights/summary-api.ts
//   createSummaryApi({ url, publishableKey, fetchFn }).read(token, personId) -> { ok: true, rows, pending, reports } | { ok: false, code: 'offline' | 'failed' | 'forbidden' }
// Privacy rules: values come only by POST rpc/chart_values (the profile id in the body); the two counts are GETs whose address holds no marker code, no value, no date and no profile id;
// nothing is sent with a cookie or a referrer; a pending value is counted and never returned.
import { describe, expect, it } from 'vitest';
import { createSummaryApi } from '../src/insights/summary-api.ts';
import { row } from './helpers/summary-rows.ts';

const PERSON = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
interface Call { url: string; method: string; body: string | null; init: RequestInit }
function api(handlers: { chart?: () => Response | Promise<Response>; pending?: () => Response | Promise<Response>; docs?: () => Response | Promise<Response> } = {}) {
  const calls: Call[] = [];
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const fetchFn = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : null, init: init ?? {} });
    if (url.includes('/rpc/chart_values')) return (handlers.chart ?? (() => json([])))();
    if (url.includes('lab_values')) return (handlers.pending ?? (() => json([])))();
    if (url.includes('documents')) return (handlers.docs ?? (() => json([])))();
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
  it('STORY-028 no request has the profile id, a marker code, a value or a date in its address; no cookie, no referrer, and the key and token only in headers', async () => {
    const { calls, s } = api();
    await s.read('tok-secret', PERSON);
    expect(calls.length).toBeGreaterThanOrEqual(3);
    for (const c of calls) {
      expect(c.url, c.url).not.toContain(PERSON);
      expect(c.url).not.toMatch(/marker|value_|taken_on|\d{4}-\d{2}-\d{2}|tok-secret/);
      expect(c.init.credentials).toBe('omit');
      expect(c.init.referrerPolicy).toBe('no-referrer');
      expect(c.method === 'POST' ? c.url.includes('/rpc/chart_values') : true, 'the only POST is the chart read').toBe(true);
    }
  });
  it('STORY-028 AC-7 pending values are counted for this person only and never returned as rows; reports are counted for this person only', async () => {
    const { s } = api({
      chart: () => new Response(JSON.stringify([row({ id: 'a1' })]), { status: 200 }),
      pending: () => new Response(JSON.stringify([{ profile_id: PERSON }, { profile_id: PERSON }, { profile_id: OTHER }]), { status: 200 }),
      docs: () => new Response(JSON.stringify([{ profile_id: PERSON }, { profile_id: OTHER }, { profile_id: OTHER }]), { status: 200 }),
    });
    const r = await s.read('t', PERSON);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.pending).toBe(2); expect(r.reports).toBe(1); expect(r.rows).toHaveLength(1); }
  });
  it('STORY-028 the count reads select profile_id only (no marker, no value, no date column)', async () => {
    const { calls, s } = api();
    await s.read('t', PERSON);
    for (const c of calls.filter((x) => x.method === 'GET')) {
      const sel = /select=([^&]+)/.exec(c.url)?.[1] ?? '';
      expect(sel, c.url).toBe('profile_id');
    }
  });
  it('STORY-028 a failed or refused values read is failed or forbidden, a network failure is offline, and a failed count is a failure (never "no values waiting")', async () => {
    expect(await api({ chart: () => new Response('{}', { status: 500 }) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'failed' });
    expect(await api({ chart: () => new Response('{}', { status: 403 }) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await api({ chart: () => Promise.reject(new TypeError('network')) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'offline' });
    expect(await api({ pending: () => new Response('{}', { status: 500 }) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'failed' });
    expect(await api({ docs: () => Promise.reject(new TypeError('network')) }).s.read('t', PERSON)).toMatchObject({ ok: false, code: 'offline' });
  });
});
