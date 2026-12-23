// STORY-114 (with STORY-113 AC2, AC6): the shared rules, requests and store of a correction. Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { checkCorrection, createCorrection, createCorrectionsApi, pointSentence, reasonIssue, startFields, testOptions, withTest, type CorrectionAnswer, type CorrectionRead, type CorrectionValue } from '../src/index.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const PERSON = '22222222-2222-4222-8222-222222222222';
const DOC = '33333333-3333-4333-8333-333333333333';
const value = (o: Partial<CorrectionValue> = {}): CorrectionValue => ({
  id: ID, documentId: DOC, profileId: PERSON, pageNo: 1, bbox: [0.1, 0.1, 0.5, 0.02], rawText: 'LDL 1420', markerCode: 'LDL_C', valueOriginal: '1420', unitOriginal: 'mg/dl',
  valueNormalised: 1420, unitNormalised: 'mg/dL', refRangeText: '0 - 130', refLow: 0, refHigh: 130, flag: 'H', origin: 'parser', status: 'confirmed', version: 3, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14', ...o,
});
const now = { markerCode: 'LDL_C', value: '1420', unit: 'mg/dl' };

describe('STORY-114 AC3, AC4: the checks before anything is sent', () => {
  it('STORY-114 the fields start with what the value holds', () => {
    expect(startFields(now)).toEqual({ markerCode: 'LDL_C', value: '1420', unit: 'mg/dL' });
  });
  it.each([['', 'number'], ['abc', 'number'], ['14,2', 'number'], ['1420', 'nothing'], ['1420.0', 'nothing']])('STORY-114 "%s" is refused as %s', (typed, issue) => {
    expect(checkCorrection(now, { ...startFields(now), value: typed })).toEqual({ ok: false, issue });
  });
  it('STORY-114 a changed number is sent with the printed unit as it was', () => {
    expect(checkCorrection(now, { ...startFields(now), value: '142' })).toEqual({ ok: true, body: { p_value_original: '142', p_unit_original: 'mg/dl', p_value_normalised: 142, p_unit_normalised: 'mg/dL', p_marker_code: 'LDL_C' } });
  });
  it('STORY-114 only the unit: the number is sent as printed and converted', () => {
    const r = checkCorrection(now, { ...startFields(now), unit: 'mmol/L' });
    expect(r.ok && r.body.p_value_original).toBe('1420');
    expect(r.ok && r.body.p_unit_original).toBe('mmol/L');
    expect(r.ok && r.body.p_value_normalised).toBeGreaterThan(1420);
  });
  it('STORY-114 another test asks for the unit again when it does not fit, and never picks one', () => {
    const f = withTest(startFields(now), 'HBA1C', 'mg/dl');
    expect(f.unit).toBeNull();
    expect(checkCorrection(now, f)).toEqual({ ok: false, issue: 'unit' });
    expect(withTest(startFields(now), 'HDL_C', 'mg/dl').unit).toBe('mg/dL');
  });
  it('STORY-114 the list of tests is empty until something is typed', () => {
    expect(testOptions('  ')).toEqual([]);
    expect(testOptions('ldl').map((t) => t.code)).toContain('LDL_C');
  });
});

describe('STORY-114 AC5, STORY-113 AC2: the reason', () => {
  it('STORY-114 a reason is required, and "Something else" needs 3 to 200 characters that show', () => {
    expect(reasonIssue(null, '')).toEqual({ kind: 'missing' });
    expect(reasonIssue('read_wrong', '')).toBeNull();
    expect(reasonIssue('other', ' ab ')).toEqual({ kind: 'short' });
    expect(reasonIssue('other', '\u200B\u200B\u200B\u200B')).toEqual({ kind: 'short' });
    expect(reasonIssue('other', 'x'.repeat(200))).toBeNull();
    expect(reasonIssue('other', 'x'.repeat(212))).toEqual({ kind: 'long', over: 12 });
  });
});

describe('STORY-114 the requests', () => {
  const api = (fetchFn: typeof fetch) => createCorrectionsApi({ url: 'https://x.test/', publishableKey: 'k', fetchFn });
  const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  it('STORY-114 AC13 the value and the reason travel in the body only', async () => {
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => res(200, 4));
    const r = await api(f as typeof fetch).correct('t', { p_value_id: ID, p_expected_version: 3, p_value_original: '142', p_unit_original: 'mg/dL', p_value_normalised: 142, p_unit_normalised: 'mg/dL', p_marker_code: 'LDL_C', p_reason_code: 'other', p_reason: 'MARKER words' });
    expect(r).toEqual({ ok: true, version: 4 });
    expect(String(f.mock.calls[0]![0])).toBe('https://x.test/rest/v1/rpc/correct_reading');
    expect(f.mock.calls[0]![1]!.method).toBe('POST');
  });
  it.each([
    [400, { message: 'changed_meanwhile' }, 'changed_meanwhile'], [403, { message: 'not_allowed' }, 'not_allowed'], [400, { message: 'reason_required' }, 'reason_required'],
    [400, { message: 'rate_limited' }, 'rate_limited'], [401, {}, 'not_allowed'], [502, {}, 'no_answer'], [500, { message: 'something with 142' }, 'no_answer'],
  ])('STORY-114 an answer %i %o is %s', async (status, body, kind) => {
    const r = await api((async () => res(status, body)) as typeof fetch).correct('t', { p_value_id: ID } as never);
    expect(r).toEqual({ ok: false, kind });
  });
  it('STORY-114 the "Corrected" mark asks for ids only, and not for changes made while checking', async () => {
    const f = vi.fn(async (_u: unknown) => res(200, [{ lab_value_id: ID }]));
    expect([...(await api(f as typeof fetch).correctedIds('t'))]).toEqual([ID]);
    const url = String(f.mock.calls[0]![0]);
    expect(url).toContain('change_history?select=lab_value_id&');
    expect(url).toContain('before->>verification_status=neq.pending');
    expect(url).not.toMatch(/reason|value_original|profile_id/);
  });
});

/** A store over a scripted server: each list is answered in order. */
function harness(reads: CorrectionRead[], answers: CorrectionAnswer[]) {
  const sent: unknown[] = [];
  const api = {
    read: vi.fn(async () => reads.shift()!),
    correct: vi.fn(async (_t: string, r: unknown) => { sent.push(r); return answers.shift()!; }),
    correctedIds: vi.fn(async () => new Set<string>()),
  };
  return { store: createCorrection({ api, token: async () => 't' }), sent, api };
}
const ok = (v: CorrectionValue): CorrectionRead => ({ ok: true, value: v });
const fixed = () => value({ valueOriginal: '142', valueNormalised: 142, flag: null, version: 4 });
async function toWhy(h: ReturnType<typeof harness>, typed = '142') {
  await h.store.open(ID);
  h.store.edit();
  h.store.setValue(typed);
  h.store.next();
}

describe('STORY-114 the store', () => {
  it('STORY-114 AC5 "Save" without a reason sends nothing and keeps what was typed', async () => {
    const h = harness([ok(value())], []);
    await toWhy(h);
    await h.store.save();
    expect(h.store.state().reasonIssue).toEqual({ kind: 'missing' });
    expect(h.store.state().fields.value).toBe('142');
    expect(h.sent).toEqual([]);
  });
  it('STORY-114 AC6 a saved correction shows at once and says so', async () => {
    const h = harness([ok(value()), ok(fixed())], [{ ok: true, version: 4 }]);
    await toWhy(h);
    h.store.setReason('read_wrong');
    h.store.setReasonText('ignored for a fixed reason');
    await h.store.save();
    expect(h.sent).toEqual([{ p_value_id: ID, p_expected_version: 3, p_value_original: '142', p_unit_original: 'mg/dl', p_value_normalised: 142, p_unit_normalised: 'mg/dL', p_marker_code: 'LDL_C', p_reason_code: 'read_wrong', p_reason: null }]);
    expect(h.store.state()).toMatchObject({ step: 'value', done: true, saved: 1, value: { valueOriginal: '142' } });
  });
  it('STORY-114 AC7 someone else changed it: nothing is overwritten, the value now is shown, the typing stays', async () => {
    const h = harness([ok(value()), ok(value({ valueOriginal: '128', version: 4 }))], [{ ok: false, kind: 'changed_meanwhile' }]);
    await toWhy(h);
    h.store.setReason('read_wrong');
    await h.store.save();
    expect(h.store.state()).toMatchObject({ step: 'edit', problem: 'conflict', done: false, saved: 0, value: { valueOriginal: '128', version: 4 }, fields: { value: '142' }, reasonCode: 'read_wrong' });
  });
  it('STORY-114 AC9 no answer, and the read shows it saved: it is done', async () => {
    const h = harness([ok(value()), ok(fixed())], [{ ok: false, kind: 'no_answer' }]);
    await toWhy(h);
    h.store.setReason('read_wrong');
    await h.store.save();
    expect(h.store.state()).toMatchObject({ done: true, saved: 1, problem: null });
  });
  it('STORY-114 AC9 no answer, and the read shows no change: "Nothing was changed"', async () => {
    const h = harness([ok(value()), ok(value())], [{ ok: false, kind: 'no_answer' }]);
    await toWhy(h);
    h.store.setReason('read_wrong');
    await h.store.save();
    expect(h.store.state()).toMatchObject({ problem: 'failed', done: false, step: 'why' });
  });
  it('STORY-114 AC9 no answer and no read: nothing is claimed, and a second try finds its own first one', async () => {
    const h = harness([ok(value()), { ok: false, code: 'offline' }, ok(fixed())], [{ ok: false, kind: 'no_answer' }, { ok: false, kind: 'changed_meanwhile' }]);
    await toWhy(h);
    h.store.setReason('read_wrong');
    await h.store.save();
    expect(h.store.state().problem).toBe('unsure');
    await h.store.save();
    expect(h.store.state()).toMatchObject({ done: true, saved: 1 });
    expect(h.sent).toHaveLength(2);
    expect((h.sent[1] as { p_expected_version: number }).p_expected_version).toBe(3);
  });
  it('STORY-114 an earlier try of one\'s own is not called someone else\'s change', async () => {
    const h = harness([ok(value()), { ok: false, code: 'offline' }, ok(fixed())], [{ ok: false, kind: 'no_answer' }, { ok: false, kind: 'changed_meanwhile' }]);
    await toWhy(h);
    h.store.setReason('read_wrong');
    await h.store.save();
    h.store.back();
    h.store.setValue('124');
    h.store.next();
    await h.store.save();
    expect(h.store.state()).toMatchObject({ problem: 'earlier', step: 'edit', fields: { value: '124' }, saved: 1 });
  });
  it('STORY-114 AC8 a refusal for the role, and the limit', async () => {
    for (const [kind, problem] of [['not_allowed', 'refused'], ['rate_limited', 'limit']] as const) {
      const h = harness([ok(value())], [{ ok: false, kind }]);
      await toWhy(h);
      h.store.setReason('read_wrong');
      await h.store.save();
      expect(h.store.state().problem).toBe(problem);
    }
  });
  it('STORY-114 an answer that arrives after the sheet closed changes nothing', async () => {
    let answer!: (a: CorrectionAnswer) => void;
    const h = harness([ok(value())], []);
    h.api.correct.mockImplementation(() => new Promise<CorrectionAnswer>((r) => { answer = r; }));
    await toWhy(h);
    h.store.setReason('read_wrong');
    const saving = h.store.save();
    await vi.waitFor(() => expect(h.api.correct).toHaveBeenCalled());
    h.store.dispose();
    answer({ ok: true, version: 4 });
    await saving;
    expect(h.store.state()).toMatchObject({ value: null, done: false, saved: 0 });
  });
});

describe('STORY-114 AC6: the point sentence', () => {
  it('STORY-114 a corrected point says so', () => {
    expect(pointSentence({ date: '2026-06-14', value: 142, unit: 'mg/dL', status: 'high', band: null, verified: true, sourceDeleted: false, corrected: true })).toMatch(/, corrected$/);
  });
});
