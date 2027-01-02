// STORY-125, ADR-014: a test that is not in the dictionary: what is checked before it is sent, which values are one trend, how every list names it, and that its name is in no address. Names and
// values are invented.
import { describe, expect, it, vi } from 'vitest';
import {
  addOptions, addSeries, buildSeries, buildSummary, cardForRow, chartOfTest, createChartApi, createCorrection, createCorrectionsApi, createReview, createReviewApi, displayValue, emptyChart, findSeries,
  knownTestsNamed, listReportValues, ownNameKey, ownTestFields, ownTestOptions, ownUnitKey, seriesInfo, rowsById, seriesName, summaryConfig, testGroups, validateOwnTest,
  type ChartRow, type CorrectionValue, type ReviewValue,
} from '../src/index.ts';
import { correctionEntry } from '../src/export/corrections.ts';
import { parseValueRow } from '../src/insights/report-doc.ts';

const P = '22222222-2222-4222-8222-222222222222';
const DOC = '33333333-3333-4333-8333-333333333333';
const id = (n: number): string => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => {
  const value = o.value_original ?? '12.5';
  return { id: id(++n), profile_id: P, document_id: DOC, page_no: 1, marker_code: null, own_test_name: 'Canary Index', value_original: value, unit_original: 'zz/mL',
    value_normalised: /^\d/.test(value) ? Number(value) : null, unit_normalised: /^\d/.test(value) ? (o.unit_original ?? 'zz/mL') : null, ref_low: 10, ref_high: 20, ref_range_text: '10 - 20', flag: null,
    taken_on: '2026-01-10', verification_status: 'confirmed', source_deleted: false, ...o };
};
const form = { name: 'Canary Index', value: '12.5', unit: 'zz/mL', range: '10 - 20' };

describe('STORY-125 the form', () => {
  it('STORY-125 what is typed is sent as typed, with the limits of the printed range', () => {
    expect(validateOwnTest({ name: ' Canary Index ', value: ' 1,25,000 ', unit: ' zz/mL ', range: '1,00,000 - 2,00,000' })).toEqual({ ok: true, inTrends: true,
      body: { p_own_test_name: 'Canary Index', p_value_original: '1,25,000', p_unit_original: 'zz/mL', p_ref_range_text: '1,00,000 - 2,00,000', p_ref_low: 100000, p_ref_high: 200000 } });
  });
  it.each([['< 30', null, 30], ['up to 30', null, 30], ['>= 5 zz/mL', 5, null], ['10 \u2013 20', 10, 20], ['see note', null, null], ['', null, null]])('STORY-125 range "%s"', (range, low, high) => {
    const r = validateOwnTest({ ...form, range });
    expect(r.ok && [r.body.p_ref_range_text, r.body.p_ref_low, r.body.p_ref_high]).toEqual([range === '' ? null : range, low, high]);
  });
  it.each([
    [{ name: ' ' }, { name: 'missing' }], [{ name: '123' }, { name: 'missing' }], [{ name: 'n'.repeat(101) }, { name: 'long' }], [{ value: '' }, { value: 'missing' }], [{ value: 'abc' }, { value: 'number' }],
    [{ value: '1,2' }, { value: 'number' }], [{ value: '1e5' }, { value: 'number' }], [{ value: '0.1234567' }, { value: 'number' }], [{ value: '1000000000000000' }, { value: 'number' }], [{ value: '< -5' }, { value: 'number' }],
    [{ unit: '12.5' }, { unit: 'number' }], [{ unit: 'u'.repeat(51) }, { unit: 'long' }], [{ range: 'r'.repeat(201) }, { range: 'long' }], [{ range: '20 - 10' }, { range: 'reversed' }],
  ])('STORY-125 %o says what to put right', (typed, issues) => {
    expect(validateOwnTest({ ...form, ...typed })).toEqual({ ok: false, issues });
  });
  it('STORY-125 a sign stays with its number, a printed word is kept and not promised to Trends, and no unit is fine', () => {
    expect(validateOwnTest({ ...form, value: '< 0.5' })).toMatchObject({ ok: true, inTrends: true, body: { p_value_original: '< 0.5' } });
    expect(validateOwnTest({ ...form, value: 'Nil', unit: '', range: 'Nil' })).toMatchObject({ ok: true, inTrends: false, body: { p_value_original: 'Nil', p_unit_original: '', p_ref_range_text: 'Nil', p_ref_low: null } });
  });
  it('STORY-125 control characters are taken out; a range that was not touched keeps the limits it was read with; no change is no save', () => {
    const now = { ownTestName: 'Canary Index', valueOriginal: '12.5', unitOriginal: 'zz/mL', refRangeText: 'Adults 10 to 20', refLow: 10, refHigh: 20 };
    expect(ownTestFields(now)).toEqual({ ...form, range: 'Adults 10 to 20' });
    expect(validateOwnTest(ownTestFields(now), now)).toEqual({ ok: false, issues: { nothing: true } });
    expect(validateOwnTest({ ...ownTestFields(now), name: 'Canary\u202E Ratio' }, now)).toMatchObject({ ok: true, body: { p_own_test_name: 'Canary Ratio', p_ref_low: 10, p_ref_high: 20 } });
  });
});

describe('STORY-125 which values are one trend', () => {
  it('STORY-125 the same name and unit, however they are written, are one; another unit is another trend and no value is lost', () => {
    const a = row({ own_test_name: 'Canary-Index', taken_on: '2026-02-01', value_original: '14' });
    const b = row({ own_test_name: 'CANARY  INDEX', unit_original: 'ZZ / ml', taken_on: '2025-02-01', value_original: '11' });
    const other = row({ unit_original: 'zz/L', taken_on: '2026-03-01' });
    const s = buildSeries([a, b, other]);
    expect(s.map((x) => [x.markerCode, x.ownName, x.points.map((p) => p.value)])).toEqual([[`own:${b.id}`, 'Canary-Index', [11, 14]], [`own:${other.id}`, 'Canary Index', [12.5]]]);
    expect(s[0]!.points.map((p) => p.status)).toEqual(['in_range', 'in_range']);
  });
  it('STORY-125 milli and mega, % and #, and letters of another script are told apart', () => {
    expect(ownUnitKey('mIU/mL')).not.toBe(ownUnitKey('MIU/mL'));
    expect(ownUnitKey('\u00b5g/dL')).toBe(ownUnitKey('ug / DL'));
    expect(ownNameKey('NEUT%')).not.toBe(ownNameKey('NEUT#'));
    expect(ownNameKey('\u0BB5\u0BBF\u0BA4\u0BBF')).not.toBe('');
    expect(ownNameKey('\u0BB5\u0BBF\u0BA4\u0BBF')).not.toBe(ownNameKey('\u0BAA\u0BB0\u0BBF'));
  });
  it('STORY-125 a dictionary test and an own name never join, also when they are spelt the same', () => {
    const listed = row({ marker_code: 'HBA1C', own_test_name: null, unit_original: '%', unit_normalised: '%', value_original: '6.1' });
    const own = row({ own_test_name: 'HbA1c', unit_original: '%', value_original: '6.3' });
    expect(buildSeries([listed, own]).map((s) => s.markerCode)).toEqual(['HBA1C', `own:${own.id}`]);
  });
  it('STORY-125 a sign is listed and not drawn, no unit is drawn, a word or a waiting value is in no trend', () => {
    const s = buildSeries([row({ value_original: '<5' }), row({ unit_original: '', own_test_name: 'Canary Ratio' }), row({ value_original: 'Nil', own_test_name: 'Canary Word' }), row({ verification_status: 'pending', own_test_name: 'Canary Wait' })]);
    expect(s.map((x) => [x.ownName, x.points.length, x.signed!.length])).toEqual([['Canary Index', 0, 1], ['Canary Ratio', 1, 0]]);
  });
  it('STORY-125 a row without a name and without a marker is in no trend, as before', () => { expect(buildSeries([row({ own_test_name: null })])).toEqual([]); });
  it('STORY-125 the key holds no name, and an open screen finds its trend after an older report came in', () => {
    const late = row({ taken_on: '2026-05-01' });
    const key = buildSeries([late])[0]!.markerCode;
    expect(key).not.toMatch(/canary/i);
    const more = buildSeries([late, row({ taken_on: '2020-05-01' })]);
    expect(more[0]!.markerCode).not.toBe(key);
    expect(findSeries(more, key)).toBe(more[0]);
    expect(chartOfTest(key, more)?.series).toEqual([more[0]]);
    expect(findSeries(more, 'own:nothing')).toBeUndefined();
  });
  it('STORY-125 two tests that print no unit never share an axis; the same printed unit may', () => {
    const s = buildSeries([row({ unit_original: '' }), row({ unit_original: '', own_test_name: 'Canary Ratio' }), row({ own_test_name: 'Canary Two' }), row({ own_test_name: 'Canary Three' })]);
    const one = addSeries(emptyChart(), s[0]!);
    expect(addSeries(one.chart, s[1]!)).toMatchObject({ ok: false, messageKey: 'chart.unitMismatch' });
    expect(addOptions(one.chart, s).find((o) => o.name === 'Canary Ratio')?.reason).toBe('different_unit');
    expect(addSeries(addSeries(emptyChart(), s[2]!).chart, s[3]!).ok).toBe(true);
  });
});

describe('STORY-125 how it is named and shown', () => {
  const rows = [row({ value_original: '25', taken_on: '2026-06-01' }), row({ own_test_name: '\u0BB5\u0BBF\u0BA4\u0BBF', value_original: '12' })];
  const series = buildSeries(rows);
  it('STORY-125 the list of Trends: the printed name, under Other, found by it in any script', () => {
    const g = testGroups(series);
    expect(g.map((x) => [x.key, x.tests.map((t) => [t.name, t.unit, t.latestText, t.status])])).toEqual([['other', [['Canary Index', 'zz/mL', '25', 'high'], ['\u0BB5\u0BBF\u0BA4\u0BBF', 'zz/mL', '12', 'in_range']]]]);
    expect(testGroups(series, 'canary').flatMap((x) => x.tests).map((t) => t.name)).toEqual(['Canary Index']);
    expect(testGroups(series, '\u0BB5\u0BBF').flatMap((x) => x.tests)).toHaveLength(1);
    expect(testGroups(series, 'zzz')).toEqual([]);
    expect(series.map(seriesName)).toEqual(['Canary Index', '\u0BB5\u0BBF\u0BA4\u0BBF']);
  });
  it('STORY-125 a point says the name and the value as printed, with nothing converted', () => {
    const info = seriesInfo(series[0]!, rowsById(rows)).get(rows[0]!.id)!;
    expect([info.seriesName, info.valueText, info.unit, info.rangeText, info.reported]).toEqual(['Canary Index', '25', 'zz/mL', '10 to 20', null]);
    expect(displayValue(row({ unit_original: 'mmol/L', value_original: '5.10' }))).toMatchObject({ value: 5.1, text: '5.10', unit: 'mmol/L', converted: false, review: false });
  });
  it('STORY-125 a list row has its own card; Home makes none, counts a High one, and a newer normal result ends it', () => {
    expect(cardForRow(rows[0]!)).toMatchObject({ name: 'Canary Index', valueText: '25', unit: 'zz/mL', status: 'high', low: 10, high: 20 });
    const s = buildSummary(rows, summaryConfig);
    expect([s.outAll, s.latestAll, s.notShownFlagged]).toEqual([[], [], 1]);
    expect(buildSummary([...rows, row({ taken_on: '2026-07-01' })], summaryConfig).notShownFlagged).toBe(0);
    expect(buildSummary([...rows, row({ taken_on: '2026-07-01', unit_original: 'zz/L' })], summaryConfig).notShownFlagged).toBe(1);
  });
  it('STORY-125 the list of a report, its counts and the download', () => {
    const v: ReviewValue = { id: id(900), documentId: DOC, profileId: P, pageNo: 1, bbox: null, rawText: 'row text', markerCode: null, ownTestName: 'Canary Index', valueOriginal: '12.5', unitOriginal: 'zz/mL', valueNormalised: 12.5,
      unitNormalised: 'zz/mL', refRangeText: '10 - 20', refLow: 10, refHigh: 20, flag: null, origin: 'parser', status: 'confirmed' };
    expect(listReportValues([v])[0]).toMatchObject({ name: 'Canary Index', value: '12.5', state: 'in_range' });
    const stored = { document_id: DOC, verification_status: 'confirmed', value_original: '12.5', unit_original: '', marker_code: null, value_normalised: 12.5, unit_normalised: '' };
    expect(parseValueRow({ ...stored, own_test_name: 'Canary Index' })?.inTrends).toBe(false);
    expect(parseValueRow({ ...stored, unit_normalised: 'zz/mL', own_test_name: 'Canary Index' })?.inTrends).toBe(true);
    const before = { value_original: '12.5', unit_original: 'zz/mL', marker_code: null, flag: null, own_test_name: 'Canary Index', ref_range_text: '10 - 20' };
    const entry = correctionEntry({ id: 'x', at: '2026-06-01T00:00:00Z', profile_id: P, actor_account_id: null, action: 'correct_reading', before, after: { ...before, own_test_name: 'Canary Ratio' }, reason_code: 'typed_wrong', reason: null, erased_at: null }, 'P', undefined);
    expect(entry).toMatchObject({ before: { test: 'Canary Index', range: '10 - 20' }, after: { test: 'Canary Ratio' } });
  });
  it('STORY-125 the names a person used are offered again, newest first; a name of the list is pointed out and never chosen', () => {
    expect(ownTestOptions([row({ taken_on: '2025-01-01' }), row({ own_test_name: 'CANARY INDEX', taken_on: '2026-01-01' }), row({ own_test_name: 'Other', taken_on: '2026-02-01' }), row({ own_test_name: null })])).toEqual([{ name: 'Other', unit: 'zz/mL' }, { name: 'CANARY INDEX', unit: 'zz/mL' }]);
    expect(ownTestOptions([row(), row({ own_test_name: 'Other' })], 'can')).toEqual([{ name: 'Canary Index', unit: 'zz/mL' }]);
    expect(knownTestsNamed('hba1c').map((t) => t.code)).toEqual(['HBA1C']);
    expect(knownTestsNamed('Canary Index')).toEqual([]);
  });
});

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status });
const opts = (f: unknown) => ({ url: 'https://x.test', publishableKey: 'k', fetchFn: f as typeof fetch });

describe('STORY-125 the requests', () => {
  const stored = (o: Partial<ChartRow> = {}) => { const r: Record<string, unknown> = { ...row(o) }; delete r.own_test_name; return r; };
  it('STORY-125 the names are read only when a value has no test, by POST, and the key of an own trend is never sent', async () => {
    const own = stored(); const listed = stored({ marker_code: 'HBA1C' }); const ldl = stored({ marker_code: 'LDL_C' });
    const f = vi.fn(async (u: string, _i: RequestInit) => json(200, u.endsWith('own_test_names') ? [{ id: own.id, own_test_name: 'Canary Index' }, { id: listed.id, own_test_name: 'Never' }] : [own, listed, ldl]));
    const all = await createChartApi(opts(f)).chartValues('t', P);
    expect(all.ok && all.rows.map((r) => r.own_test_name ?? null)).toEqual(['Canary Index', null, null]);
    const some = await createChartApi(opts(f)).chartValues('t', P, [`own:${own.id as string}`, 'HBA1C']);
    expect(some.ok && some.rows.map((r) => r.id)).toEqual([own.id, listed.id]);
    expect(f.mock.calls.every(([u, i]) => i.method === 'POST' && !/canary|own:|hba1c|2222/i.test(u))).toBe(true);
    expect(f.mock.calls.map(([, i]) => JSON.parse(i.body as string) as unknown)).toEqual([{ p_profile: P, p_markers: null }, { p_profile: P }, { p_profile: P, p_markers: null }, { p_profile: P }]);
    const g = vi.fn(async () => json(200, [listed]));
    await createChartApi(opts(g)).chartValues('t', P);
    expect(g).toHaveBeenCalledTimes(1);
  });
  it('STORY-125 a server without the function has no own tests; a failed read of the names fails the read, so no test goes missing without a word', async () => {
    const read = (second: () => Response | Promise<Response>) => createChartApi(opts((u: string) => (u.endsWith('own_test_names') ? second() : json(200, [stored()])))).chartValues('t', P);
    expect(await read(() => json(404, {}))).toMatchObject({ ok: true, rows: [{ marker_code: null }] });
    expect(await read(() => json(500, { message: 'x' }))).toMatchObject({ ok: false, code: 'failed' });
    expect(await read(() => Promise.reject(new TypeError('x')))).toMatchObject({ ok: false, code: 'offline' });
  });
  const body = { p_own_test_name: 'Canary Index', p_value_original: '12.5', p_unit_original: 'zz/mL', p_ref_range_text: '10 - 20', p_ref_low: 10, p_ref_high: 20 };
  it('STORY-125 a waiting value is saved by one POST: what was typed is in the body only', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => json(200, 1));
    expect(await createReviewApi(opts(f)).saveOwnTest('t', id(1), body)).toEqual({ ok: true });
    expect(f.mock.calls[0]![0]).toBe('https://x.test/rest/v1/rpc/save_own_test');
    expect(JSON.parse(f.mock.calls[0]![1].body as string)).toEqual({ p_value_id: id(1), p_expected_version: null, ...body });
  });
  it.each([['changed_meanwhile', 400, 'invalid_transition'], ['invalid_transition', 403, 'invalid_transition'], ['invalid_name', 400, 'invalid_value'], ['invalid_range', 400, 'invalid_value'], ['rate_limited', 400, 'rate_limited'], ['not_allowed', 403, 'not_allowed'], ['anything else', 500, 'server']])('STORY-125 the server says %s', async (message, status, kind) => {
    expect(await createReviewApi(opts(async () => json(status, { message }))).saveOwnTest('t', id(1), body)).toEqual({ ok: false, kind });
  });
  it('STORY-125 a correction uses the same function with the version and the reason', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => json(200, 4));
    const req = { p_value_id: id(1), p_expected_version: 3, ...body, p_reason_code: 'read_wrong' as const, p_reason: null };
    expect(await createCorrectionsApi(opts(f)).saveOwnTest('t', req)).toEqual({ ok: true, version: 4 });
    expect([f.mock.calls[0]![0], JSON.parse(f.mock.calls[0]![1].body as string)]).toEqual(['https://x.test/rest/v1/rpc/save_own_test', req]);
    expect(await createCorrectionsApi(opts(async () => json(400, { message: 'invalid_unit' }))).saveOwnTest('t', req)).toEqual({ ok: false, kind: 'invalid_value' });
  });
});

const TOKEN = `h.${btoa(JSON.stringify({ sub: P }))}.s`;
describe('STORY-125 the stores', () => {
  const waiting: ReviewValue = { id: id(1), documentId: DOC, profileId: P, pageNo: 1, bbox: null, rawText: 'Canary Index 12.5', markerCode: null, valueOriginal: '12.5', unitOriginal: 'zz/mL', valueNormalised: null, unitNormalised: null,
    refRangeText: '10 - 20', refLow: 10, refHigh: 20, flag: null, origin: 'parser', status: 'pending' };
  const review = async (answer: unknown) => {
    const saveOwnTest = vi.fn(async (..._a: unknown[]) => answer);
    const store = createReview({ api: { load: async () => ({ ok: true, values: [waiting], docs: [{ id: DOC, status: 'ready', deletedAt: null, docDate: null, createdAt: '2026-01-01' }] }), saveOwnTest, stillWaiting: async () => ({ ok: true, waiting: false }) } as never, token: async () => TOKEN, durationMs: () => 1, startTimer: () => 0, clearTimer: () => {} });
    await store.load(P); store.start();
    return { store, saveOwnTest };
  };
  it('STORY-125 Values to check: the open value is saved under the name on the paper, and leaves the queue', async () => {
    const { store, saveOwnTest } = await review({ ok: true });
    expect(store.state().view).toBe('unreadable');
    expect(await store.changeOwn({ name: 'Canary Index', value: '12.5', unit: 'zz/mL', range: '10 - 20' })).toBe(true);
    expect(saveOwnTest.mock.calls[0]!.slice(1, 3)).toEqual([id(1), body('12.5')]);
    expect([store.state().queue.counts.waiting, store.state().checked.confirmed, store.state().snackbar?.kind]).toEqual([0, 1, 'changed']);
  });
  it('STORY-125 a wrong field sends nothing; a failed save keeps the value waiting and can be tried again', async () => {
    const a = await review({ ok: true });
    expect(await a.store.changeOwn({ name: '', value: '12.5', unit: '', range: '' })).toBe(false);
    expect([a.store.state().problem, a.saveOwnTest.mock.calls.length]).toEqual(['field', 0]);
    const b = await review({ ok: false, kind: 'network' });
    expect(await b.store.changeOwn({ name: 'Canary Index', value: '12.5', unit: '', range: '' })).toBe(false);
    expect([b.store.state().problem, b.store.state().queue.counts.waiting]).toEqual(['saveError', 1]);
    await b.store.retrySave();
    expect(b.saveOwnTest).toHaveBeenCalledTimes(2);
  });
  function body(value: string, name = 'Canary Index') { return { p_own_test_name: name, p_value_original: value, p_unit_original: 'zz/mL', p_ref_range_text: '10 - 20', p_ref_low: 10, p_ref_high: 20 }; }

  const own: CorrectionValue = { ...waiting, ownTestName: 'Canary Index', valueNormalised: 12.5, unitNormalised: 'zz/mL', status: 'confirmed', version: 3, takenOn: '2026-01-10', noReport: false, docDate: '2026-01-10' };
  const correction = async (value: CorrectionValue) => {
    const sent: unknown[] = []; let now = value;
    const store = createCorrection({ token: async () => 't', api: {
      read: async () => ({ ok: true, value: now }), correctedIds: async () => new Set<string>(),
      correct: async (_t, r) => { sent.push(r); now = { ...now, version: 4, markerCode: r.p_marker_code, ownTestName: null }; return { ok: true, version: 4 }; },
      saveOwnTest: async (_t, r) => { sent.push(r); now = { ...now, version: 4, markerCode: null, ownTestName: r.p_own_test_name, valueOriginal: r.p_value_original }; return { ok: true, version: 4 }; },
    } });
    await store.open(value.id);
    return { store, sent };
  };
  it('STORY-125 a saved own test opens in its own form, with every field as it is, and needs a reason', async () => {
    const { store, sent } = await correction(own);
    store.edit();
    expect(store.state().own).toEqual({ name: 'Canary Index', value: '12.5', unit: 'zz/mL', range: '10 - 20' });
    expect([store.next(), store.state().ownIssues]).toEqual([false, { nothing: true }]);
    store.setOwn({ value: '15.2' });
    expect(store.next()).toBe(true);
    await store.save();
    expect([sent.length, store.state().reasonIssue]).toEqual([0, { kind: 'missing' }]);
    store.setReason('read_wrong');
    await store.save();
    expect(sent).toEqual([{ p_value_id: own.id, p_expected_version: 3, p_reason_code: 'read_wrong', p_reason: null, ...body('15.2') }]);
    expect([store.state().done, store.state().value?.valueOriginal]).toEqual([true, '15.2']);
  });
  it('STORY-125 a listed test becomes an own test, and an own test a listed one; what was typed is kept', async () => {
    const a = await correction({ ...own, ownTestName: null, markerCode: 'HBA1C', valueOriginal: '6.1', unitOriginal: '%' });
    a.store.edit(); a.store.setValue('7.5'); a.store.editOwn('Canary Index');
    expect(a.store.state().own).toMatchObject({ name: 'Canary Index', value: '7.5', unit: '%' });
    a.store.next(); a.store.setReason('read_wrong'); await a.store.save();
    expect(a.sent[0]).toMatchObject({ p_own_test_name: 'Canary Index', p_value_original: '7.5', p_unit_original: '%' });
    const b = await correction(own);
    b.store.edit(); b.store.setOwn({ value: '7.5', unit: '%' }); b.store.chooseTest('HBA1C');
    expect([b.store.state().own, b.store.state().fields]).toEqual([null, { markerCode: 'HBA1C', value: '7.5', unit: '%' }]);
    b.store.next(); b.store.setReason('read_wrong'); await b.store.save();
    expect(b.sent[0]).toMatchObject({ p_marker_code: 'HBA1C', p_value_original: '7.5' });
  });
});
