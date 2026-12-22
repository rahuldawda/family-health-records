import { describe, expect, it } from 'vitest';
import { createSummaryApi } from '../src/insights/summary-api.ts';

const PERSON = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
describe('STORY-028 AC-7 the counts are not cut at one answer', () => {
  it('STORY-028 AC-7 pending values over the 1000-row answer limit are all counted, by paging with the Range header (same address)', async () => {
    const total = 2300;
    const seen: Array<{ url: string; range: string }> = [];
    const fetchFn = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      if (url.includes('/rpc/chart_values')) return new Response('[]', { status: 200 });
      const range = (init?.headers as Record<string, string>).range!;
      seen.push({ url, range });
      const [a, b] = range.split('-').map(Number) as [number, number];
      const rows = url.includes('lab_values') ? Array.from({ length: Math.max(0, Math.min(b + 1, total) - a) }, (_, i) => ({ profile_id: (a + i) % 2 === 0 ? PERSON : OTHER })) : [];
      return new Response(JSON.stringify(rows), { status: 206 });
    };
    const r = await createSummaryApi({ url: 'http://api.test', publishableKey: 'k', fetchFn }).read('t', PERSON);
    expect(r).toMatchObject({ ok: true, pending: 1150, reports: 0 });
    const lab = seen.filter((x) => x.url.includes('lab_values'));
    expect(lab.map((x) => x.range)).toEqual(['0-999', '1000-1999', '2000-2999']);
    expect(new Set(lab.map((x) => x.url)).size).toBe(1);
    expect(lab[0]!.url).not.toContain(PERSON);
  });
  it('STORY-028 AC-7 a count that fails on a later page is a failure, never a smaller number', async () => {
    let n = 0;
    const fetchFn = async (input: string | URL | Request): Promise<Response> => {
      const url = String(input);
      if (url.includes('/rpc/chart_values') || url.includes('documents')) return new Response('[]', { status: 200 });
      return ++n === 1 ? new Response(JSON.stringify(Array.from({ length: 1000 }, () => ({ profile_id: PERSON }))), { status: 206 }) : new Response('{}', { status: 500 });
    };
    expect(await createSummaryApi({ url: 'http://api.test', publishableKey: 'k', fetchFn }).read('t', PERSON)).toMatchObject({ ok: false, code: 'failed' });
  });
});
