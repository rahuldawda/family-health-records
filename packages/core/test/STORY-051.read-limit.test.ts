// STORY-051: every read of our API ends, by default. React Native's Android client has no timeout and a browser ends a dead request late, so a read without a limit can leave a screen waiting for ever.
// The limit lives in one place (src/api-fetch.ts). These tests fail when a new read can go round it: an api with its own fetch, a new method that waits for ever, or a new POST endpoint nobody has
// said is a read or a write.
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, isApiRead, READ_TIMEOUT_MS, WRITE_ENDPOINTS, PAGES_TIMEOUT_MS, WRITE_TIMEOUT_MS } from '../src/api-fetch.ts';
import { createBackend } from '../src/backend-api.ts';
import { createExportSource, EXPORT_READ_TIMEOUT_MS } from '../src/export/sources.ts';
import { createFamilyApi } from '../src/family-api.ts';
import { createSessionManager } from '../src/session.ts';
import { createChartApi } from '../src/insights/chart-api.ts';
import { createDocumentInfoApi } from '../src/insights/document-info.ts';

/** Endpoints called by POST that change nothing (sign-download and sign-export also write an activity entry: asking again adds one more). STORY-110 added my_consent_state, a read. */
const POST_READS = ['get-about-you', 'my_consent_state', 'list-invites', 'list-withdrawn-profiles', 'withdraw-consent-preview', 'invite-preview', 'sign-download', 'sign-export', 'chart_values', 'trends_counts', 'my_deletion_status', 'my_offline_emergency_cards', 'find_duplicate_documents', 'own_test_names'];

const SRC = new URL('../src/', import.meta.url);
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => ({ name: f, text: readFileSync(new URL(f, SRC), 'utf8') }));

const ID = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ID }))}.x`;

/** A server that never answers, and ignores the abort: the limit must not depend on the platform honouring it. */
function silent() {
  const seen: { url: string; method: string }[] = [];
  const fetchFn = ((url: string, init?: RequestInit) => { seen.push({ url, method: init?.method ?? 'GET' }); return new Promise<Response>(() => {}); }) as unknown as typeof fetch;
  return { seen, options: { url: 'https://x.test', publishableKey: 'k', fetchFn } };
}
async function settles(p: Promise<unknown>, ms: number): Promise<boolean> {
  let done = false;
  void p.then(() => { done = true; }, () => { done = true; });
  await vi.advanceTimersByTimeAsync(ms);
  return done;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('STORY-051 which requests are limited', () => {
  it('STORY-051 reads: every GET of the API, and every POST that is not a write', () => {
    expect(isApiRead('https://x.test/rest/v1/profiles?select=id')).toBe(true);
    expect(isApiRead('https://x.test/functions/v1/a-new-read', 'POST')).toBe(true);
    expect(isApiRead('https://x.test/rest/v1/rpc/a_new_read', 'POST')).toBe(true);
  });
  it('STORY-051 writes, sign-in and file links are not', () => {
    for (const name of WRITE_ENDPOINTS) {
      expect(isApiRead(`https://x.test/functions/v1/${name}`, 'POST'), name).toBe(false);
      expect(isApiRead(`https://x.test/rest/v1/rpc/${name}`, 'POST'), name).toBe(false);
    }
    expect(isApiRead('https://x.test/rest/v1/document_pages', 'POST')).toBe(false);
    expect(isApiRead('https://x.test/rest/v1/lab_values?id=eq.1', 'PATCH')).toBe(false);
    expect(isApiRead('https://x.test/auth/v1/token?grant_type=refresh_token', 'POST')).toBe(false);
    expect(isApiRead('https://files.test/storage/v1/object/sign/a.pdf?token=1')).toBe(false);
    expect(isApiRead('https://files.test/bucket/a.pdf?X-Amz-Signature=1', 'PUT')).toBe(false);
  });
  it('STORY-051 every endpoint core names is in one of the two lists', () => {
    const named = sources.filter((s) => s.name !== 'api-fetch.ts').flatMap((s) => [...s.text.matchAll(/(?:functions\/v1\/|rpc\/|\bpost\(')(?!rest\/)([a-z][a-z_-]+)/g)].map((m) => m[1]!));
    expect(named.length).toBeGreaterThan(20);
    expect([...new Set(named)].filter((n) => !WRITE_ENDPOINTS.has(n) && !POST_READS.includes(n))).toEqual([]);
    expect(POST_READS.filter((n) => WRITE_ENDPOINTS.has(n))).toEqual([]);
  });
  it('STORY-051 no file of core makes its own request: the fetch comes from apiFetch', () => {
    const own = sources.filter((s) => s.name !== 'api-fetch.ts' && /fetchFn\s*\?\?|(?<![\w.])fetch\(/.test(s.text)).map((s) => s.name);
    expect(own).toEqual([]);
  });
});

describe('STORY-051 no method that reads waits for ever', () => {
  const PERSON = { groupId: ID, profileId: ID, requestId: ID, accountId: ID, targetAccountId: ID, limit: 10, token: 't', nonce: 'n', channel: 'app' };
  /** Arguments after the access token; anything not listed gets an id and then an object. */
  const ARGS: Record<string, unknown[]> = { loadActivityRows: [TOKEN, { limit: 10 }], listInvites: [TOKEN, { groupId: ID }], savePages: [TOKEN, ID, []] };
  const apis: [string, (o: ReturnType<typeof silent>['options']) => Record<string, unknown>][] = [
    ['family', (o) => createFamilyApi(o) as never],
    ['chart', (o) => createChartApi(o) as never],
    ['documentInfo', (o) => createDocumentInfoApi(o) as never],
  ];

  it.each(apis)('STORY-051 %s: every method that reads ends within the limit', async (_name, make) => {
    const names = Object.keys(make(silent().options)).filter((n) => n !== 'emergencyCardPort');
    const waiting: string[] = [];
    for (const method of names) {
      const s = silent();
      const fn = make(s.options)[method] as (...a: unknown[]) => Promise<unknown>;
      const args = method === 'documentInfo' ? [TOKEN, [ID]] : (ARGS[method] ?? [TOKEN, ID, PERSON]);
      const done = await settles(Promise.resolve(fn(...args)), READ_TIMEOUT_MS);
      if (!done && s.seen.some((r) => isApiRead(r.url, r.method))) waiting.push(method);
    }
    expect(waiting).toEqual([]);
  });
  it('STORY-051 the emergency card port, the invite preview and the privacy record end too', async () => {
    const o = silent().options;
    expect(await settles(createFamilyApi(o).emergencyCardPort(TOKEN).get(ID), READ_TIMEOUT_MS)).toBe(true);
    expect(await settles(createBackend(o).invitePreview('t'), READ_TIMEOUT_MS)).toBe(true);
    expect(await settles(createBackend(o).myPrivacyConsent(TOKEN), READ_TIMEOUT_MS)).toBe(true);
  });
  it('STORY-051 an export read ends too, after the longer export limit', async () => {
    const source = createExportSource(silent().options, async () => TOKEN);
    const read = source.source.profiles();
    expect(await settles(read, EXPORT_READ_TIMEOUT_MS - 1)).toBe(false);
    expect(await settles(read, 1)).toBe(true);
  });
  it('STORY-051 a body that stops half-way ends the same way', async () => {
    const half = (async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) })) as unknown as typeof fetch;
    expect(await settles(createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: half }).listInvites(TOKEN, { groupId: ID }), READ_TIMEOUT_MS)).toBe(true);
  });
  it('STORY-051 an answer passes through unchanged, an empty body included', async () => {
    const f = apiFetch({ fetchFn: (async () => new Response('', { status: 406 })) as unknown as typeof fetch });
    const res = await f('https://x.test/rest/v1/profiles');
    expect([res.ok, res.status]).toEqual([false, 406]);
    await expect(res.json()).rejects.toThrow();
  });
});

// A write gets a limit only where the sentence its screen shows for a failure is still true when the change was in fact saved (or the failure is silent): export ("Nothing was saved": no file was made),
// the look and the unavailable choices (silent), and the two steps of an upload before the file is sent ("Nothing was added": no report is finished).
describe('STORY-051 which writes are limited', () => {
  const call = (path: string, run: (api: ReturnType<typeof createFamilyApi>) => Promise<unknown>, limit: number) => async () => {
    const server = silent();
    const got = run(createFamilyApi(server.options)).then((v) => ({ v }), (e: unknown) => ({ e }));
    expect(await settles(got, limit - 1), `${path} before the limit`).toBe(false);
    expect(await settles(got, 1), `${path} at the limit`).toBe(true);
    return got;
  };

  it('STORY-051 a family export that cannot be recorded in time is refused', async () => {
    expect(await call('record_export', (a) => a.recordExport(TOKEN), READ_TIMEOUT_MS)()).toEqual({ v: false });
  });
  it('STORY-051 the look and the unavailable choices end as "not saved"', async () => {
    expect(await call('set_my_ui_mode', (a) => a.writeUiMode(TOKEN, 'calm'), READ_TIMEOUT_MS)()).toEqual({ v: false });
    expect(await call('clear_my_unavailable_choices', (a) => a.clearUnavailableChoices(TOKEN), READ_TIMEOUT_MS)()).toEqual({ v: false });
  });
  it('STORY-051 starting an upload ends as offline, and so does saving its page text, after longer', async () => {
    expect(await call('create-upload', (a) => a.createUpload(TOKEN, {}), READ_TIMEOUT_MS)()).toEqual({ v: { ok: false, code: 'offline' } });
    const pages = await call('document_pages', (a) => a.savePages(TOKEN, ID, []), PAGES_TIMEOUT_MS)();
    expect((pages as { e: unknown }).e).toBeInstanceOf(TypeError);
  });
  it('STORY-051 a sign-out that gets no answer still wipes this device', async () => {
    const backend = createBackend(silent().options);
    let wiped = false;
    const manager = createSessionManager({
      store: { load: async () => ({ accessToken: TOKEN, refreshToken: 'r', expiresAt: 4_000_000_000 }), save: async () => {}, clear: async () => {} },
      refresh: async () => ({ ok: false, reason: 'network' }), revoke: () => backend.logout(TOKEN), wipeCache: async () => { wiped = true; }, now: () => 0,
    });
    const done = manager.signOut();
    expect(await settles(done, READ_TIMEOUT_MS)).toBe(true);
    expect(wiped).toBe(true);
  });
  it('STORY-051 a family write ends as "offline" after its longer limit, and the screen then reads the state again', async () => {
    const a = createFamilyApi(silent().options);
    const writes = [a.changeRole(TOKEN, { targetAccountId: ID, role: 'member' }), a.removeMember(TOKEN, { accountId: ID }), a.requestLeave(TOKEN), a.withdrawConsent(TOKEN, ID)];
    expect(await settles(writes[0]!, WRITE_TIMEOUT_MS - 1)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    for (const w of writes) expect(await w).toMatchObject({ ok: false, code: 'offline' });
  });
  it('STORY-051 deleting, keeping and agreeing again end too, because the state is read afterwards', async () => {
    const a = createFamilyApi(silent().options);
    const writes = [a.requestDeletion(TOKEN, 'app').catch(() => 'offline'), a.cancelDeletion(TOKEN), a.recordConsentAgain(TOKEN, { privacyTextVersion: '1', familyTextVersion: '1' })];
    expect(await settles(writes[0]!, WRITE_TIMEOUT_MS - 1)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await Promise.all(writes)).toEqual(['offline', 'offline', { ok: false, code: 'offline' }]);
  });
  it('STORY-051 every other write still waits for its answer', async () => {
    const backend = createBackend(silent().options);
    expect(await settles(backend.redeemInvite(TOKEN, {} as never).catch(() => undefined), 10 * PAGES_TIMEOUT_MS)).toBe(false);
  });
});

describe('STORY-051 the group state and a caller\'s own abort', () => {
  it('STORY-051 the leave requests are read after the memberships, so an approval cannot be missed between them and read as a removal', async () => {
    const asked: string[] = [];
    let answer!: (r: Response) => void;
    const fetchFn = ((url: string) => { asked.push(url.split('/v1/')[1]!.split('?')[0]!); return new Promise<Response>((r) => { answer = r; }); }) as unknown as typeof fetch;
    const got = createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn }).loadGroupState(TOKEN);
    await vi.advanceTimersByTimeAsync(1);
    expect(asked).toEqual(['memberships']);
    answer(new Response('[{"group_id":"g"}]'));
    await vi.advanceTimersByTimeAsync(1);
    expect(asked).toEqual(['memberships', 'leave_requests']);
    answer(new Response('[]'));
    expect(await got).toEqual({ ok: true, state: { groupId: 'g', approvedLeaves: [] } });
  });
  it.each([['later', false], ['already', true]])('STORY-051 a limited request still ends when its caller aborts (%s)', async (_n, early) => {
    const fetchFn = ((_url: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
      const end = () => reject(new DOMException('aborted', 'AbortError'));
      if (init?.signal?.aborted) end(); else init?.signal?.addEventListener('abort', end);
    })) as unknown as typeof fetch;
    const mine = new AbortController();
    if (early) mine.abort();
    const got = apiFetch({ fetchFn })('https://x.test/rest/v1/profiles', { signal: mine.signal }).then(() => 'answered', (e: Error) => e.name);
    mine.abort();
    expect(await got).toBe('AbortError');
  });
});
