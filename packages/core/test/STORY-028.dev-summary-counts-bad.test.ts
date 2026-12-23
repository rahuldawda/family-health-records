import { describe, expect, it } from 'vitest';
import { createSummaryApi } from '../src/insights/summary-api.ts';

const PERSON = '11111111-2222-4333-8444-555555555555';
const read = (counts: unknown) => createSummaryApi({ url: 'http://api.test', publishableKey: 'k', fetchFn: async (u) => new Response(JSON.stringify(String(u).includes('trends_counts') ? counts : []), { status: 200 }) }).read('t', PERSON);
describe('STORY-028 AC-7 a count that is not a number is a failure', () => {
  it.each([
    ['a text pending_count', [{ marker_code: 'A', pending_count: '2', report_count: 1 }]],
    ['a missing report_count', [{ marker_code: 'A', pending_count: 2 }]],
    ['a null pending_count', [{ marker_code: 'A', pending_count: null, report_count: 1 }]],
    ['a row that is not an object', [{ marker_code: 'A', pending_count: 1, report_count: 1 }, 7]],
  ])('STORY-028 AC-7 %s makes the whole count failed, never 0', async (_n, body) => {
    expect(await read(body)).toMatchObject({ ok: false, code: 'failed' });
  });
  it('STORY-028 AC-7 good rows still sum', async () => {
    expect(await read([{ pending_count: 2, report_count: 3 }, { pending_count: 1, report_count: 3 }])).toMatchObject({ ok: true, pending: 3, reports: 3 });
  });
});
