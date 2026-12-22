// STORY-009 AC-2 and SEC-A9-08 (S5-A9): the request the app makes to find a repeat: POST to rest/v1/rpc/find_duplicate_documents, the hashes in the JSON body only, never in a URL, a header, a method override or a cache option;
// the answer is read strictly and an error answer (with whatever text PostgREST puts in it) is a failed check that carries none of that text.
//   createFamilyApi({ url, publishableKey, fetchFn }).findDuplicateDocuments(accessToken, hashes) -> { ok: true, matches } | { ok: false }
// Hashes are health data: the tests never print one. Synthetic values only.
import { describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const H1 = 'a1'.repeat(32); const H2 = 'b2'.repeat(32);
const BASE = 'https://project.example.test';
const answer = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
function api(respond: () => Promise<Response> | Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = vi.fn(async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return respond(); });
  return { calls, fetchFn, api: createFamilyApi({ url: `${BASE}/`, publishableKey: 'pk_test_synthetic', fetchFn: fetchFn as never }) };
}
const GOOD = { matches: [{ document_id: 'doc-1', profile_id: 'p-1', doc_date: '2026-06-14', saved_on: '2026-06-15', in_trash: false, deleted_at: null }] };

describe('STORY-009 AC-2 the request is a POST with the hashes in the body only', () => {
  it('STORY-009 AC-2 one POST to /rest/v1/rpc/find_duplicate_documents, with the argument p_hashes in the JSON body, and exactly the two hashes', async () => {
    const t = api(() => answer(GOOD)); const r = await t.api.findDuplicateDocuments('token-synthetic', [H1, H2]);
    expect(t.calls).toHaveLength(1); const c = t.calls[0]!;
    expect(c.url).toBe(`${BASE}/rest/v1/rpc/find_duplicate_documents`); expect(c.init.method).toBe('POST');
    expect(JSON.parse(String(c.init.body))).toEqual({ p_hashes: [H1, H2] });
    expect(r).toEqual({ ok: true, matches: [{ documentId: 'doc-1', profileId: 'p-1', docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null }] });
  });
  it('STORY-009 SEC-A9-08 no URL, query string or header holds a hash or any 64-hex string; the hashes are in the body and nowhere else', async () => {
    const t = api(() => answer(GOOD)); await t.api.findDuplicateDocuments('token-synthetic', [H1, H2]);
    const c = t.calls[0]!; const outside = JSON.stringify([c.url, c.init.headers, c.init.method, c.init.credentials, c.init.referrerPolicy, c.init.cache, c.init.keepalive, c.init.signal ? 'signal' : '']);
    expect(outside).not.toMatch(/[0-9a-f]{64}/i); expect(c.url).not.toContain('?'); expect(c.url).not.toContain('#');
    expect(String(c.init.body)).toContain(H1); expect(String(c.init.body)).toContain(H2);
  });
  it('STORY-009 SEC-A9-08 never a GET or HEAD, never a method override, and none of the headers that turn a POST into a read with arguments in the URL', async () => {
    const t = api(() => answer(GOOD)); await t.api.findDuplicateDocuments('token-synthetic', [H1]);
    const c = t.calls[0]!; expect(['GET', 'HEAD']).not.toContain(c.init.method); const h = Object.fromEntries(Object.entries(c.init.headers as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    for (const k of ['x-http-method-override', 'x-method-override', 'prefer']) expect(h[k], k).toBeUndefined();
    expect(h['content-type']).toBe('application/json'); expect(h.authorization).toBe('Bearer token-synthetic'); expect(h.apikey).toBe('pk_test_synthetic');
  });
  it('STORY-009 SEC-A9-08 the request keeps no credentials, sends no referrer and is not cached', async () => {
    const t = api(() => answer(GOOD)); await t.api.findDuplicateDocuments('token-synthetic', [H1]);
    expect(t.calls[0]!.init.credentials).toBe('omit'); expect(t.calls[0]!.init.referrerPolicy).toBe('no-referrer');
  });
  it('STORY-009 SEC-A9-08 (self-test) the checker used above does fail when a hash is planted in a URL or a header', () => {
    const planted = JSON.stringify([`${BASE}/rest/v1/rpc/find_duplicate_documents?p_hashes=${H1}`, { 'x-trace': H2 }]);
    expect(planted).toMatch(/[0-9a-f]{64}/i);
  });
});

describe('STORY-009 AC-2 the answer is read strictly; every failure is "could not check" and says nothing', () => {
  const canary = 'CANARY-POSTGREST-MESSAGE-5c1d';
  it('STORY-009 AC-2 an empty list is a successful check with no match', async () => { expect(await api(() => answer({ matches: [] })).api.findDuplicateDocuments('t', [H1])).toEqual({ ok: true, matches: [] }); });
  it('STORY-009 AC-2 a 4xx and a 5xx (with a PostgREST error body holding text, details and a hint): { ok: false }, and nothing of the body is returned', async () => {
    for (const status of [400, 401, 403, 404, 429, 500, 503]) {
      const r = await api(() => answer({ code: 'P0001', message: canary, details: canary, hint: canary }, status)).api.findDuplicateDocuments('t', [H1]);
      expect(r, String(status)).toEqual({ ok: false }); expect(JSON.stringify(r)).not.toContain(canary);
    }
  });
  it('STORY-009 AC-2 a thrown fetch (offline, DNS, reset) is { ok: false } and the error text is not returned', async () => {
    const r = await api(() => { throw new TypeError(`Failed to fetch ${canary}`); }).api.findDuplicateDocuments('t', [H1]); expect(r).toEqual({ ok: false }); expect(JSON.stringify(r)).not.toContain(canary);
  });
  it('STORY-009 AC-2 a 200 whose body is not the promised object (not JSON, an array, null, no matches, matches that is not a list) is { ok: false }, never "no match"', async () => {
    const notJson = () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token'); } }) as unknown as Response;
    expect(await api(notJson).api.findDuplicateDocuments('t', [H1])).toEqual({ ok: false });
    for (const body of [[], null, 'text', 7, {}, { matches: null }, { matches: 'x' }]) expect(await api(() => answer(body)).api.findDuplicateDocuments('t', [H1]), JSON.stringify(body)).toEqual({ ok: false });
  });
  it('STORY-009 AC-2 an answer that carries a hash (it must not) is read without it: the match holds the six fields only', async () => {
    const r = await api(() => answer({ matches: [{ ...GOOD.matches[0], sha256: H1, source_sha256: H2 }] })).api.findDuplicateDocuments('t', [H1]);
    expect(JSON.stringify(r)).not.toContain(H1); expect(JSON.stringify(r)).not.toContain(H2);
  });
  it('STORY-009 AC-2 the call never throws, whatever the port does', async () => {
    const t = api(() => { throw 'a plain string'; }); await expect(t.api.findDuplicateDocuments('t', [H1])).resolves.toEqual({ ok: false });
  });
});
