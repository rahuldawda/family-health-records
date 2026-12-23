// STORY-014 AC-2, AC-3, AC-7 and SEC-A11-04 (S5-A11): the requests the review sends, as the server sees them, and what each answer of the server means. Security: docs/security/S5-A11-plan.md section 3. Contract section 8.
// Module under test: packages/core/src/review/api.ts `createReviewApi({ url, publishableKey, fetchFn })` -> { load(token, profileId), stillWaiting(token, valueId), answer(token, valueId, body, { keepalive?, timeoutMs? }), sign(token, documentId) }
// and packages/core/src/review/answer.ts `outcomeOf(serverAnswer)`, `afterRecheck(stillWaiting, kind)`; packages/core/src/review/types.ts `mayAnswerFor(role, personId, ownPersonId)`.
// A fake `fetch` records every request; no network. Synthetic ids only.
import { describe, expect, it } from 'vitest';
import { afterRecheck, createReviewApi, mayAnswerFor, outcomeOf, type ServerAnswer } from '../src/review/index.ts';

const BASE = 'http://127.0.0.1:54321'; const KEY = 'sb_publishable_test'; const TOKEN = 'header.payload.sig';
const V1 = '11111111-1111-4111-8111-111111111111'; const P1 = '22222222-2222-4222-8222-222222222222'; const D1 = '33333333-3333-4333-8333-333333333333';
interface Seen { url: string; init: RequestInit & { keepalive?: boolean } }
function fake(answers: Array<{ status?: number; json?: unknown; throws?: boolean }>) {
  const seen: Seen[] = []; let i = 0;
  const fetchFn = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    const a = answers[Math.min(i++, answers.length - 1)] ?? { status: 200, json: [] };
    if (a.throws) throw new TypeError('network');
    return new Response(a.json === undefined ? null : JSON.stringify(a.json), { status: a.status ?? 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { api: createReviewApi({ url: `${BASE}/`, publishableKey: KEY, fetchFn }), seen };
}
const asKind = (r: ServerAnswer) => (r.ok ? 'ok' : r.kind);

describe('SEC-A11-04 every answer is one PATCH of one row with the caller\'s own session', () => {
  it('SEC-A11-04 the URL is lab_values?id=eq.<uuid> with a select of ids and columns only; the method is PATCH; the body carries the values; the headers carry the caller\'s token, not the service key', async () => {
    const { api, seen } = fake([{ json: [{ id: V1, verification_status: 'confirmed' }] }]);
    const r = await api.answer(TOKEN, V1, { verification_status: 'confirmed' });
    expect(r).toEqual({ ok: true });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe(`${BASE}/rest/v1/lab_values?id=eq.${V1}&select=id,verification_status`);
    expect(seen[0]!.init.method).toBe('PATCH');
    expect(JSON.parse(seen[0]!.init.body as string)).toEqual({ verification_status: 'confirmed' });
    const h = seen[0]!.init.headers as Record<string, string>;
    expect(h.authorization).toBe(`Bearer ${TOKEN}`); expect(h.apikey).toBe(KEY); expect(h.prefer).toBe('return=representation');
    expect(seen[0]!.init.credentials).toBe('omit'); expect(seen[0]!.init.referrerPolicy).toBe('no-referrer');
  });
  it('SEC-A11-04 no value, unit, marker or raw text is in any address: a change body travels in the body only', async () => {
    const { api, seen } = fake([{ json: [{ id: V1, verification_status: 'confirmed' }] }]);
    await api.answer(TOKEN, V1, { value_original: '987.65', unit_original: 'mg/dL', value_normalised: 987.65, unit_normalised: 'mg/dL', marker_code: 'LDL_C', verification_status: 'confirmed' });
    expect(seen[0]!.url).not.toMatch(/987|mg|LDL|CANARY/);
    expect(seen[0]!.url).toMatch(/^http:\/\/127\.0\.0\.1:54321\/rest\/v1\/lab_values\?id=eq\.[0-9a-f-]{36}&select=id,verification_status$/);
  });
  it('SEC-A11-04 an id that is not a uuid sends nothing at all (no probing, no injection into the address)', async () => {
    const { api, seen } = fake([{ json: [] }]);
    for (const bad of ['', 'abc', `${V1}&select=*`, `${V1},${V1}`, '../x', `${V1}'`]) expect((await api.answer(TOKEN, bad, { verification_status: 'confirmed' })).ok, bad).toBe(false);
    expect(seen).toEqual([]);
  });
  it('STORY-014 AC-2 keepalive is passed to fetch only when asked (the web page may close), and a time-out aborts the request through a signal', async () => {
    const a = fake([{ json: [{ id: V1 }] }]); await a.api.answer(TOKEN, V1, { verification_status: 'confirmed' }, { keepalive: true, timeoutMs: 5000 });
    expect(a.seen[0]!.init.keepalive).toBe(true); expect(a.seen[0]!.init.signal).toBeInstanceOf(AbortSignal);
    const b = fake([{ json: [{ id: V1 }] }]); await b.api.answer(TOKEN, V1, { verification_status: 'confirmed' });
    expect(b.seen[0]!.init.keepalive).toBeUndefined();
  });
});

describe('STORY-014 AC-2 what the server said, as a closed set of kinds (the server\'s own text is never passed on)', () => {
  it('STORY-014 AC-2 one row changed is ok; no row (not visible or not writable for this account) is not_allowed', async () => {
    expect(asKind(await fake([{ json: [{ id: V1 }] }]).api.answer(TOKEN, V1, {}))).toBe('ok');
    expect(asKind(await fake([{ json: [] }]).api.answer(TOKEN, V1, {}))).toBe('not_allowed');
    expect(asKind(await fake([{ json: [{ id: V1 }, { id: V1 }] }]).api.answer(TOKEN, V1, {}))).toBe('not_allowed');
  });
  it('STORY-014 AC-2 the guard\'s words: invalid_transition, not_allowed, invalid_value and rate_limited map to their kinds', async () => {
    for (const [message, kind, status] of [['invalid_transition', 'invalid_transition', 403], ['not_allowed', 'not_allowed', 403], ['invalid_value', 'invalid_value', 400], ['rate_limited', 'rate_limited', 400]] as const) {
      expect(asKind(await fake([{ status, json: { code: status === 403 ? '42501' : 'P0001', message } }]).api.answer(TOKEN, V1, {})), message).toBe(kind);
    }
  });
  it('STORY-014 AC-7 a 42501 or a 401 or a 403 with other words is not_allowed (a hand-made refusal); a 500, a 503 and an unreadable body are server; a network error is network', async () => {
    expect(asKind(await fake([{ status: 403, json: { code: '42501', message: 'new row violates row-level security policy' } }]).api.answer(TOKEN, V1, {}))).toBe('not_allowed');
    expect(asKind(await fake([{ status: 401, json: { message: 'JWT expired' } }]).api.answer(TOKEN, V1, {}))).toBe('not_allowed');
    for (const status of [500, 502, 503, 504, 418]) expect(asKind(await fake([{ status, json: { message: 'boom' } }]).api.answer(TOKEN, V1, {})), String(status)).toBe('server');
    expect(asKind(await fake([{ throws: true }]).api.answer(TOKEN, V1, {}))).toBe('network');
  });
  it('STORY-096 AC-3 the answer carries no text of the server: a message with a canary in it gives a closed kind and no string', async () => {
    const r = await fake([{ status: 400, json: { code: 'P0001', message: 'invalid_value CANARY-RAW 142 LDL', details: 'CANARY-MARKER', hint: 'CANARY-HINT' } }]).api.answer(TOKEN, V1, {});
    expect(JSON.stringify(r)).not.toMatch(/CANARY|142|LDL/);
    expect(Object.keys(r).sort()).toEqual(['kind', 'ok']);
  });
});

describe('SEC-A11-04 the queue read asks by person and status only, and what it reads back is the values of that person', () => {
  it('SEC-A11-04 the reads are GETs of lab_values filtered by profile_id and verification_status, then documents by id: no marker, value, unit, raw text or date in any address', async () => {
    const docRow = { id: D1, status: 'ready', deleted_at: null, doc_date: '2026-06-14', created_at: '2026-06-15T10:00:00Z' };
    const row = { id: V1, document_id: D1, profile_id: P1, page_no: 1, bbox: [0.1, 0.5, 0.8, 0.03], raw_text: 'Synthetic row', marker_code: 'LDL_C', value_original: '142', unit_original: 'mg/dL', value_normalised: 142, unit_normalised: 'mg/dL', ref_range_text: '150 - 199', ref_low: 150, ref_high: 199, flag: null, origin: 'parser', verification_status: 'pending' };
    const { api, seen } = fake([{ json: [row] }, { json: [] }, { json: [docRow] }]);
    const r = await api.load(TOKEN, P1);
    expect(r.ok).toBe(true);
    expect(seen.every((s) => s.init.method === 'GET')).toBe(true);
    const urls = seen.map((s) => decodeURIComponent(s.url.replace(`${BASE}/rest/v1/`, '')));
    expect(urls[0]).toMatch(new RegExp(`^lab_values\\?select=[a-z_,]+&profile_id=eq\\.${P1}&verification_status=eq\\.pending`));
    expect(urls[1]).toMatch(new RegExp(`^lab_values\\?select=[a-z_,]+&profile_id=eq\\.${P1}&verification_status=in\\.\\(confirmed,rejected\\)`));
    expect(urls[2]).toMatch(new RegExp(`^documents\\?select=[a-z_,]+&id=in\\.\\(${D1}\\)`));
    for (const u of seen.map((s) => s.url)) expect(u, u).not.toMatch(/LDL|142|mg|Synthetic|2026-06|marker_code=|value_original=|raw_text=/);
    if (r.ok) { expect(r.values).toHaveLength(1); expect(r.values[0]).toMatchObject({ id: V1, documentId: D1, profileId: P1, status: 'pending', markerCode: 'LDL_C', bbox: [0.1, 0.5, 0.8, 0.03] }); expect(r.docs).toEqual([{ id: D1, status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }]); }
  });
  it('SEC-A11-04 a profile id that is not a uuid reads nothing; a network error is offline; a 500 is failed; nothing waiting makes no document read', async () => {
    const a = fake([{ json: [] }]); expect((await a.api.load(TOKEN, 'x')).ok).toBe(false); expect(a.seen).toEqual([]);
    expect(await fake([{ throws: true }]).api.load(TOKEN, P1)).toEqual({ ok: false, code: 'offline' });
    expect(await fake([{ status: 500, json: { message: 'x' } }]).api.load(TOKEN, P1)).toEqual({ ok: false, code: 'failed' });
    const none = fake([{ json: [] }, { json: [] }]); expect(await none.api.load(TOKEN, P1)).toEqual({ ok: true, values: [], docs: [] }); expect(none.seen).toHaveLength(2);
  });
  it('SEC-A11-04 a row of the answer that is not a value of this shape, or a status the app does not know, is dropped, not shown', async () => {
    const bad = [{ id: V1, document_id: D1, profile_id: P1, verification_status: 'pending', raw_text: 'ok' }, { id: V1 }, { id: V1, profile_id: P1, verification_status: 'weird' }, null, 'x'];
    const r = await fake([{ json: bad }, { json: [] }, { json: [{ id: D1, status: 'ready', deleted_at: null, doc_date: null, created_at: '2026-06-15T10:00:00Z' }] }]).api.load(TOKEN, P1);
    expect(r.ok && r.values.length).toBe(1);
  });
  it('STORY-014 AC-7 stillWaiting is one read by id: waiting only when the value is pending and its report is ready and not in Trash', async () => {
    const live = fake([{ json: [{ id: V1, verification_status: 'pending', document_id: D1 }] }, { json: [{ id: D1 }] }]);
    expect(await live.api.stillWaiting(TOKEN, V1)).toEqual({ ok: true, waiting: true });
    expect(live.seen[0]!.url).toBe(`${BASE}/rest/v1/lab_values?select=id,verification_status,document_id&id=eq.${V1}`);
    expect(await fake([{ json: [{ id: V1, verification_status: 'pending', document_id: D1 }] }, { json: [] }]).api.stillWaiting(TOKEN, V1)).toEqual({ ok: true, waiting: false });
    expect(await fake([{ json: [{ id: V1, verification_status: 'confirmed', document_id: D1 }] }]).api.stillWaiting(TOKEN, V1)).toEqual({ ok: true, waiting: false });
    expect(await fake([{ json: [] }]).api.stillWaiting(TOKEN, V1)).toEqual({ ok: true, waiting: false });
    expect(await fake([{ throws: true }]).api.stillWaiting(TOKEN, V1)).toEqual({ ok: false, code: 'offline' });
  });
});

describe('STORY-014 AC-1 the picture\'s one download per report: sign-download is a POST of an id', () => {
  it('STORY-014 AC-1 sign is a POST of { document_id } to the function, with the caller\'s token; 404 and 429 and other failures are closed codes; the link is returned once and not kept', async () => {
    const ok = fake([{ json: { url: 'https://storage.example.test/obj?X-Amz-Signature=abc' } }]);
    expect(await ok.api.sign(TOKEN, D1)).toEqual({ ok: true, url: 'https://storage.example.test/obj?X-Amz-Signature=abc' });
    expect(ok.seen[0]!.url).toBe(`${BASE}/functions/v1/sign-download`); expect(ok.seen[0]!.init.method).toBe('POST');
    expect(JSON.parse(ok.seen[0]!.init.body as string)).toEqual({ document_id: D1 });
    expect(await fake([{ status: 404, json: {} }]).api.sign(TOKEN, D1)).toEqual({ ok: false, code: 'not_found' });
    expect(await fake([{ status: 429, json: {} }]).api.sign(TOKEN, D1)).toEqual({ ok: false, code: 'rate_limited' });
    expect(await fake([{ status: 500, json: {} }]).api.sign(TOKEN, D1)).toEqual({ ok: false, code: 'failed' });
    expect(await fake([{ throws: true }]).api.sign(TOKEN, D1)).toEqual({ ok: false, code: 'offline' });
    expect((await fake([{ json: [] }]).api.sign(TOKEN, 'not-a-uuid')).ok).toBe(false);
  });
});

describe('STORY-014 AC-2 save outcomes (contract section 8)', () => {
  it('STORY-014 AC-2 success shows the next value; invalid_transition and not_allowed ask for a re-read first; invalid_value is a field problem; rate_limited is the limit; network and server failures are a save error to retry', () => {
    expect(outcomeOf({ ok: true })).toEqual({ screen: 'next', wordsKey: null });
    expect(outcomeOf({ ok: false, kind: 'invalid_transition' }).screen).toBe('recheck');
    expect(outcomeOf({ ok: false, kind: 'not_allowed' }).screen).toBe('recheck');
    expect(outcomeOf({ ok: false, kind: 'invalid_value' })).toEqual({ screen: 'field', wordsKey: 'review.change.number' });
    expect(outcomeOf({ ok: false, kind: 'rate_limited' })).toEqual({ screen: 'limit', wordsKey: 'review.limit' });
    for (const kind of ['network', 'server'] as const) expect(outcomeOf({ ok: false, kind })).toEqual({ screen: 'error', wordsKey: 'review.saveFailed' });
  });
  it('STORY-014 AC-7 after a re-read: a value that no longer waits is gone (for both codes); a value that still waits after not_allowed is refused (a role change); after invalid_transition it is gone', () => {
    expect(afterRecheck(false, 'invalid_transition')).toBe('gone');
    expect(afterRecheck(false, 'not_allowed')).toBe('gone');
    expect(afterRecheck(true, 'invalid_transition')).toBe('gone');
    expect(afterRecheck(true, 'not_allowed')).toBe('refused');
  });
});

describe('STORY-014 AC-7 who may answer', () => {
  const ME = 'p-me'; const OTHER = 'p-other';
  it('STORY-014 AC-7 Owner and Caregiver for any person; Member for their own person only; a Viewer never', () => {
    const table: Array<['owner' | 'caregiver' | 'member' | 'viewer', string, boolean]> = [
      ['owner', ME, true], ['owner', OTHER, true], ['caregiver', ME, true], ['caregiver', OTHER, true],
      ['member', ME, true], ['member', OTHER, false], ['viewer', ME, false], ['viewer', OTHER, false],
    ];
    for (const [role, personId, want] of table) expect(mayAnswerFor(role, personId, ME), `${role} on ${personId}`).toBe(want);
  });
  it('STORY-014 AC-7 fail closed: a Member with no own person, an unknown role, no role, no person, an empty id: nobody may answer', () => {
    expect(mayAnswerFor('member', 'p-x', null)).toBe(false);
    expect(mayAnswerFor('member', '', '')).toBe(false);
    expect(mayAnswerFor('stranger' as never, ME, ME)).toBe(false);
    expect(mayAnswerFor(null, ME, ME)).toBe(false); expect(mayAnswerFor(undefined, ME, ME)).toBe(false);
    expect(mayAnswerFor('owner', null, ME)).toBe(false); expect(mayAnswerFor('caregiver', '', ME)).toBe(false);
  });
});
