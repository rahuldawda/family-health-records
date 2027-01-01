// STORY-125, ADR-014 part 4: a value the app missed is typed in by hand: what is checked before it is sent, what the answers mean, and that it is always said to be typed. Synthetic only.
import { describe, expect, it, vi } from 'vitest';
import { alreadyOnReport, createReviewApi, listReportValues, readingOf, toReviewValue, type ReadingForm } from '../src/index.ts';
import { correctionEntry } from '../src/export/corrections.ts';

const DOC = '33333333-3333-4333-8333-333333333333';
const ID = '11111111-1111-4111-8111-111111111111';
const listed = (o: Record<string, unknown> = {}, range = '135 - 145'): ReadingForm => ({ kind: 'listed', fields: { markerCode: 'NA', value: '140', unit: 'mmol/L', ...o }, range });
const own: ReadingForm = { kind: 'own', fields: { name: 'Canary Index', value: '12.5', unit: 'zz/mL', range: '' } };

describe('STORY-125 what is typed', () => {
  it('STORY-125 a listed test with its number and the limits of the printed range', () => {
    expect(readingOf(listed())).toEqual({ ok: true, reading: { p_marker_code: 'NA', p_own_test_name: null, p_value_original: '140', p_unit_original: 'mmol/L', p_value_normalised: 140, p_unit_normalised: 'mmol/L', p_ref_range_text: '135 - 145', p_ref_low: 135, p_ref_high: 145 } });
    expect(readingOf(listed({ sign: '<' }, ''))).toMatchObject({ ok: true, reading: { p_value_original: expect.stringMatching(/^< ?140$/), p_value_normalised: null, p_ref_range_text: null, p_ref_low: null } });
  });
  it('STORY-125 an own test: name, value and unit as typed, and no number of the app', () => {
    expect(readingOf(own)).toEqual({ ok: true, reading: { p_marker_code: null, p_own_test_name: 'Canary Index', p_value_original: '12.5', p_unit_original: 'zz/mL', p_value_normalised: null, p_unit_normalised: null, p_ref_range_text: null, p_ref_low: null, p_ref_high: null } });
  });
  it.each<[string, ReadingForm, unknown]>([
    ['no test', listed({ markerCode: null }), { listed: 'test' }], ['no number', listed({ value: '' }), { listed: 'number' }], ['no unit', listed({ unit: null }), { listed: 'unit' }],
    ['a range the wrong way round', listed({}, '145 - 135'), { range: 'reversed' }], ['two fields', listed({ value: 'abc' }, '145 - 135'), { listed: 'number', range: 'reversed' }],
    ['an own test with no name', { kind: 'own', fields: { name: '', value: '12.5', unit: 'zz/mL', range: '' } }, { own: { name: 'missing' } }],
  ])('STORY-125 %s: nothing is sent, and the field is named', (_, form, issues) => {
    expect(readingOf(form)).toEqual({ ok: false, issues });
  });
  it('STORY-125 the same test on this report is found, also among the waiting rows, and never a rejected one', () => {
    const v = (id: string, o: Record<string, unknown>) => toReviewValue({ id, profile_id: 'p', verification_status: 'confirmed', ...o })!;
    const all = [v('a', { marker_code: 'NA' }), v('b', { marker_code: 'NA', verification_status: 'rejected' }), v('c', { marker_code: 'K' }), v('d', { own_test_name: 'CANARY-INDEX' }), v('e', { printed_name: 'Canary index', verification_status: 'pending' }), v('f', {})];
    expect(alreadyOnReport(all, { p_marker_code: 'NA', p_own_test_name: null }).map((x) => x.id)).toEqual(['a']);
    expect(alreadyOnReport(all, { p_marker_code: null, p_own_test_name: 'Canary Index' }).map((x) => x.id)).toEqual(['d', 'e']);
  });
});

describe('STORY-125 the save', () => {
  const apiOf = (status: number | 'down', json: unknown = null) => {
    const fetchFn = vi.fn(async (_url: string, _init: RequestInit) => {
      if (status === 'down') throw new TypeError('down');
      return { ok: status < 300, status, headers: new Headers(), json: async () => json } as Response;
    });
    return { fetchFn, api: createReviewApi({ url: 'https://x.invalid', publishableKey: 'k', fetchFn: fetchFn as unknown as typeof fetch }) };
  };
  const reading = (() => { const r = readingOf(own); if (!r.ok) throw new Error('setup'); return r.reading; })();
  const at = { valueId: ID, documentId: DOC, pageNo: 2 };
  it('STORY-125 one POST, with what was typed in the body only', async () => {
    const { api, fetchFn } = apiOf(200, 0);
    expect(await api.addReading('t', at, reading)).toEqual({ ok: true });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://x.invalid/rest/v1/rpc/add_reading');
    expect(JSON.parse(String(init.body))).toEqual({ p_value_id: ID, p_document_id: DOC, p_page_no: 2, ...reading });
  });
  it.each<[string, number | 'down', unknown, string]>([
    ['no answer', 'down', null, 'no_answer'], ['a gateway error', 502, null, 'no_answer'], ['an unknown word', 400, { message: 'Canary words' }, 'no_answer'], ['a refused sign-in', 401, { message: 'JWT expired' }, 'signed_out'],
    ['no permission', 403, { message: 'not_allowed' }, 'not_allowed'], ['a taken id', 400, { message: 'changed_meanwhile' }, 'gone'], ['the limit', 400, { message: 'rate_limited' }, 'rate_limited'],
    ['a refused name', 400, { message: 'invalid_name' }, 'invalid'], ['a refused page', 400, { message: 'invalid_page' }, 'failed'],
  ])('STORY-125 %s', async (_, status, json, kind) => {
    expect(await apiOf(status, json).api.addReading('t', at, reading)).toEqual({ ok: false, kind });
  });
});

describe('STORY-125 always said to be typed by hand', () => {
  it('STORY-125 in the list of the report, and on no value the app read', () => {
    const v = (origin: string) => toReviewValue({ id: origin, profile_id: 'p', verification_status: 'confirmed', marker_code: 'NA', value_original: '140', unit_original: 'mmol/L', page_no: 1, origin })!;
    expect(listReportValues([v('manual'), v('parser')]).map((x) => [x.id, x.typed])).toEqual([['manual', true], ['parser', undefined]]);
  });
  it('STORY-125 in Trends, by ids that name nobody; a read that fails is not "none"', async () => {
    const urls: string[] = [];
    const page = Array.from({ length: 1000 }, (_, i) => ({ lab_value_id: `v${i}` }));
    const answers: (unknown[] | null)[] = [page, [{ lab_value_id: 'last' }], null];
    const fetchFn = async (url: string) => { const json = answers[urls.push(url) - 1]; return { ok: json !== null, status: json ? 200 : 500, headers: new Headers(), json: async () => json } as Response; };
    const api = createReviewApi({ url: 'https://x.invalid', publishableKey: 'k', fetchFn: fetchFn as unknown as typeof fetch });
    expect((await api.typedIds('t')).size).toBe(1001);
    expect(urls[0]).toMatch(/\/change_history\?select=lab_value_id&action=eq\.add_reading&order=id&limit=1000&offset=0$/);
    await expect(api.typedIds('t')).rejects.toThrow('typed_ids_not_read');
  });
  it('STORY-125 in the file of changes', () => {
    const entry = correctionEntry({ id: 'h', at: '2026-01-10T10:00:00Z', profile_id: 'p', actor_account_id: 'a', action: 'add_reading', before: {}, after: { own_test_name: 'Canary Index', marker_code: null, value_original: '12.5', unit_original: 'zz/mL', verification_status: 'confirmed' },
      reason_code: null, reason: null, erased_at: null }, 'Person', 'Actor');
    expect(entry).toMatchObject({ change: 'Value typed in by hand', changed_by: 'Actor', before: null, after: { test: 'Canary Index', value: '12.5', unit: 'zz/mL' } });
  });
});
