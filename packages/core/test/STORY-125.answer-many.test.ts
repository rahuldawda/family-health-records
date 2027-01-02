// STORY-125, ADR-014 part 3: the page that checks a whole report: which rows stand where, what a tick and a form save, and one call for many answers of which a part can be refused. Synthetic only.
import { describe, expect, it, vi } from 'vitest';
import { ANSWERS_PER_CALL, answerOf, answersOf, createReviewApi, rowsOfReport, startFields, tally, toReviewValue, type ReviewValue, type RowAnswer, type RowForm } from '../src/index.ts';

const DOC = '33333333-3333-4333-8333-333333333333';
const id = (n: number): string => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
let n = 0;
const val = (o: Record<string, unknown> = {}): ReviewValue => toReviewValue({
  id: id(++n), document_id: DOC, profile_id: 'p', page_no: 1, bbox: [0.1, 0.1 + n / 1000, 0.5, 0.02], raw_text: 'Synthetic row', marker_code: 'NA', value_original: '140', unit_original: 'mmol/L', value_normalised: 140,
  unit_normalised: 'mmol/L', ref_range_text: '135 - 145', ref_low: 135, ref_high: 145, verification_status: 'pending', printed_name: 'Sodium', wait_reason: 'not_digital', version: 0, ...o })!;
const unknown = (o: Record<string, unknown> = {}) => val({ marker_code: null, value_original: '12.5', unit_original: 'zz/mL', ref_range_text: '10 - 20', ref_low: 10, ref_high: 20, printed_name: 'Canary Index', wait_reason: 'name_unknown', ...o });
const code = answerOf(val(), { kind: 'same' });
if (!code.ok) throw new Error('the dictionary has no such test');

describe('STORY-125 which rows stand where', () => {
  it('STORY-125 doubtful, new and clearly read rows, each in the order of the paper', () => {
    const late = val({ page_no: 2 }); const clear = val(); const doubt = val({ wait_reason: 'inequality' }); const fresh = unknown(); const old = val({ wait_reason: null }); const done = val({ verification_status: 'confirmed' });
    const r = rowsOfReport([late, clear, doubt, fresh, old, done]);
    expect([r.clear.map((x) => x.value.id), r.newTests.map((x) => [x.value.id, x.tick]), r.closely.map((x) => [x.value.id, x.doubt, x.tick])])
      .toEqual([[clear.id, late.id], [[fresh.id, true]], [[doubt.id, 'sign', true], [old.id, 'all', true]]]);
  });
  it('STORY-125 a row with no number, or with no name, has nothing to agree with', () => {
    const r = rowsOfReport([val({ value_original: '' }), unknown({ value_original: null }), unknown({ printed_name: null, wait_reason: null }), val({ marker_code: 'NOT_IN_THE_LIST' })]);
    expect(r.closely.map((x) => [x.doubt, x.tick])).toEqual([['number', false], ['number', false], ['all', false], ['name', true]]);
    expect([r.newTests, r.clear]).toEqual([[], []]);
  });
});

describe('STORY-125 what a tick and a form save', () => {
  it('STORY-125 a tick on a listed test agrees; on a new one it keeps name, value, unit and range as printed', () => {
    const a = val(); const b = unknown();
    expect(answerOf(a, { kind: 'same' })).toEqual({ ok: true, answer: { id: a.id, version: 0, kind: 'same' } });
    expect(answerOf(b, { kind: 'same' })).toEqual({ ok: true, answer: { id: b.id, version: 0, kind: 'own', body: { p_own_test_name: 'Canary Index', p_value_original: '12.5', p_unit_original: 'zz/mL', p_ref_range_text: '10 - 20', p_ref_low: 10, p_ref_high: 20 } } });
    expect(answerOf(unknown({ value_original: '' }), { kind: 'same' })).toEqual({ ok: false, issues: { form: true } });
    expect(answerOf(b, { kind: 'notResult' })).toMatchObject({ answer: { kind: 'notResult' } });
  });
  const fields = (v: ReviewValue) => startFields({ markerCode: v.markerCode, value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '' });
  it('STORY-125 a form that changed nothing is a tick; a new number is a change; the range is sent only when it was changed', () => {
    const v = val();
    expect(answerOf(v, { kind: 'listed', fields: fields(v), range: '135 - 145' })).toMatchObject({ answer: { kind: 'same' } });
    const number = answerOf(v, { kind: 'listed', fields: { ...fields(v), value: '141' }, range: ' 135 - 145 ' });
    expect(number).toMatchObject({ answer: { kind: 'change', body: { p_value_original: '141', p_marker_code: 'NA' } } });
    expect(number.ok && 'range' in number.answer).toBe(false);
    expect(answerOf(v, { kind: 'listed', fields: fields(v), range: '130 - 145' })).toMatchObject({ answer: { kind: 'change', body: { p_value_original: '140', p_value_normalised: 140, p_marker_code: 'NA' }, range: { text: '130 - 145', low: 130, high: 145 } } });
    expect(answerOf(v, { kind: 'listed', fields: fields(v), range: '' })).toMatchObject({ answer: { kind: 'change', range: { text: null, low: null, high: null } } });
  });
  it('STORY-125 a form that is not right names every field', () => {
    const v = val();
    expect(answerOf(v, { kind: 'listed', fields: { ...fields(v), value: 'abc' }, range: '145 - 135' })).toEqual({ ok: false, issues: { listed: 'number', range: 'reversed' } });
    expect(answerOf(v, { kind: 'own', fields: { name: '', value: '1', unit: '', range: '' } })).toEqual({ ok: false, issues: { own: { name: 'missing' } } });
  });
  it('STORY-125 only what the person ticked is sent, in the order of the paper; an unfinished form and an answered row are not', () => {
    const [a, b, c, d, e] = [val(), unknown(), val(), val(), val({ verification_status: 'confirmed' })];
    const forms = new Map<string, RowForm>([[c.id, { kind: 'same' }], [b.id, { kind: 'same' }], [d.id, { kind: 'listed', fields: { ...fields(d), value: '' } }], [e.id, { kind: 'same' }]]);
    expect(answersOf([d, c, b, a, e], forms).map((x) => [x.id, x.kind])).toEqual([[b.id, 'own'], [c.id, 'same']]);
  });
});

describe('STORY-125 one call for many answers', () => {
  type Reply = { status?: number; json: unknown } | 'down';
  const apiOf = (...replies: Reply[]) => {
    const sent: { url: string; body: { p_document_id: string; p_answers: Record<string, unknown>[] } }[] = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      const r = replies[sent.length]; sent.push({ url, body: JSON.parse(String(init.body)) as never });
      if (r === undefined || r === 'down') throw new TypeError('down');
      const status = r.status ?? 200;
      return { ok: status < 300, status, headers: new Headers(), json: async () => r.json } as Response;
    });
    return { sent, api: createReviewApi({ url: 'https://x.invalid', publishableKey: 'k', fetchFn: fetchFn as unknown as typeof fetch }) };
  };
  const same = (k: number): RowAnswer => ({ id: id(k), version: 0, kind: 'same' });
  const okRows = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({ id: id(from + i), ok: true, version: 1 }));

  it('STORY-125 what was typed is in the body, and the address names nothing', async () => {
    const b = unknown(); const v = val();
    const own = answerOf(b, { kind: 'same' }); const change = answerOf(v, { kind: 'listed', fields: { markerCode: 'NA', value: '141', unit: 'mmol/L' }, range: '130 - 145' });
    if (!own.ok || !change.ok) throw new Error('setup');
    const { api, sent } = apiOf({ json: [{ id: b.id, ok: true, version: 1 }, { id: v.id, ok: true, version: 1 }, { id: id(900), ok: true, version: 1 }] });
    expect(await api.answerMany('t', DOC, [own.answer, change.answer, { id: id(900), version: 2, kind: 'notResult' }])).toEqual([b.id, v.id, id(900)].map((x) => ({ id: x, ok: true, version: 1 })));
    expect(sent[0]!.url).toBe('https://x.invalid/rest/v1/rpc/answer_readings');
    expect(sent[0]!.body).toEqual({ p_document_id: DOC, p_answers: [
      { id: b.id, version: 0, answer: 'own', own_test_name: 'Canary Index', value_original: '12.5', unit_original: 'zz/mL', ref_range_text: '10 - 20', ref_low: 10, ref_high: 20 },
      { id: v.id, version: 0, answer: 'change', marker_code: 'NA', value_original: '141', unit_original: 'mmol/L', value_normalised: 141, unit_normalised: 'mmol/L', ref_range_text: '130 - 145', ref_low: 130, ref_high: 145 },
      { id: id(900), version: 2, answer: 'not_result' }] });
  });
  it('STORY-125 each row has its own result, and the words of the server are not passed on', async () => {
    const codes = ['changed_meanwhile', 'invalid_transition', 'not_allowed', 'invalid_name', 'invalid_range', 'rate_limited', 'failed', 'Canary words'];
    const { api } = apiOf({ json: [{ id: id(1), ok: true, version: 1 }, ...codes.map((c, i) => ({ id: id(i + 2), ok: false, code: c }))] });
    const r = await api.answerMany('t', DOC, Array.from({ length: 9 }, (_, i) => same(i + 1)));
    expect(r.map((x) => (x.ok ? 'ok' : x.kind))).toEqual(['ok', 'gone', 'gone', 'not_allowed', 'invalid', 'invalid', 'rate_limited', 'failed', 'failed']);
    expect(tally(r)).toEqual({ saved: [id(1)], gone: [id(2), id(3)], kept: [4, 5, 6, 7, 8, 9].map(id), why: 'not_allowed' });
  });
  it('STORY-125 a longer list goes in calls of 100, one after the other', async () => {
    const { api, sent } = apiOf({ json: okRows(1, 100) }, { json: okRows(101, 30) });
    const r = await api.answerMany('t', DOC, Array.from({ length: 130 }, (_, i) => same(i + 1)));
    expect([ANSWERS_PER_CALL, sent.map((s) => s.body.p_answers.length), r.every((x) => x.ok), r.length]).toEqual([100, [100, 30], true, 130]);
  });
  it.each<[string, Reply, string]>([
    ['no answer', 'down', 'no_answer'], ['a gateway error', { status: 502, json: null }, 'no_answer'], ['a refused sign-in', { status: 401, json: { message: 'JWT expired' } }, 'signed_out'],
    ['no permission', { status: 403, json: { message: 'not_allowed' } }, 'not_allowed'], ['a refused call', { status: 400, json: { message: 'bad_request' } }, 'failed'], ['an answer that does not match', { json: okRows(7, 30) }, 'no_answer'],
  ])('STORY-125 %s: what was saved before stays saved, and the rest is not sent', async (_, reply, kind) => {
    const { api, sent } = apiOf({ json: okRows(1, 100) }, reply);
    const r = await api.answerMany('t', DOC, Array.from({ length: 230 }, (_x, i) => same(i + 1)));
    expect([sent.length, r.filter((x) => x.ok).length, new Set(r.slice(100).map((x) => (x.ok ? 'ok' : x.kind)))]).toEqual([2, 100, new Set([kind])]);
  });
  it('STORY-125 a check-up of 250 rows is one save on the screen: three calls, one result for each row, and one sum', async () => {
    const second = okRows(101, 100).map((r, i) => (i === 7 ? { id: r.id, ok: false, code: 'changed_meanwhile' } : i === 8 ? { id: r.id, ok: false, code: 'invalid_value' } : r));
    const { api, sent } = apiOf({ json: okRows(1, 100) }, { json: second }, { json: okRows(201, 50) });
    const r = await api.answerMany('t', DOC, Array.from({ length: 250 }, (_, i) => same(i + 1)));
    const t = tally(r);
    expect([sent.map((s) => s.body.p_answers.length), r.map((x) => x.id)]).toEqual([[100, 100, 50], Array.from({ length: 250 }, (_, i) => id(i + 1))]);
    expect([t.saved.length, t.gone, t.kept, t.why]).toEqual([248, [id(108)], [id(109)], 'invalid']);
  });
  it('STORY-125 at the hourly limit nothing more is sent', async () => {
    const { api, sent } = apiOf({ json: [...okRows(1, 99), { id: id(100), ok: false, code: 'rate_limited' }] });
    const r = await api.answerMany('t', DOC, Array.from({ length: 120 }, (_, i) => same(i + 1)));
    expect([sent.length, tally(r).saved.length, tally(r).kept.length, tally(r).why]).toEqual([1, 99, 21, 'rate_limited']);
  });
  it('STORY-125 nothing ticked, nothing sent; an id that is none is never sent', async () => {
    const { api, sent } = apiOf();
    expect(await api.answerMany('t', DOC, [])).toEqual([]);
    expect(await api.answerMany('t', DOC, [{ id: 'x', version: 0, kind: 'same' }])).toEqual([{ id: 'x', ok: false, kind: 'failed' }]);
    expect(sent).toHaveLength(0);
  });
});
