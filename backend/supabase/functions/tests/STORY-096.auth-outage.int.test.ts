// STORY-096 AC6: when Supabase Auth cannot answer (5xx, 429, 408, no connection, no answer in time, an unreadable answer), a function that acts for a signed-in person answers 503
// `service_unavailable` ("try again"), never 401. 401 `unauthorized` is only for a token Auth refused. In every case the function stops at the session check: no other request is made.
// The real functions are loaded with a stand-in Deno global and fetch, so this needs no stack. Synthetic values only.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const root = resolve(import.meta.dirname, '..');
/** Every function that asks who the caller is, found in the code, so a new one is covered the day it is added. */
const names = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== '_shared' && d.name !== 'tests')
  .map((d) => d.name)
  .filter((n) => /\b(authedPost|userIdOf|callerId)\b/.test(readFileSync(resolve(root, n, 'index.ts'), 'utf8')))
  .sort();

type Handler = (req: Request) => Promise<Response>;
const handlers = new Map<string, Handler>();
const calls: string[] = [];
let auth: (init?: RequestInit) => Promise<Response> = async () => new Response('{}', { status: 200 });

beforeAll(async () => {
  let loading = '';
  vi.stubGlobal('Deno', {
    serve: (h: Handler) => { handlers.set(loading, h); },
    env: { get: (k: string) => ({ SUPABASE_URL: 'http://stand.invalid', SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-key' })[k] },
  });
  vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
    calls.push(String(url));
    if (String(url) !== 'http://stand.invalid/auth/v1/user') return new Response('null', { status: 200 });
    return auth(init);
  });
  for (const n of names) { loading = n; await import(`../${n}/index.ts`); }
}, 60_000);
afterEach(() => { calls.length = 0; vi.useRealTimers(); });
afterAll(() => { vi.unstubAllGlobals(); });

const request = (authorization: string | null = 'Bearer synthetic-session-token') =>
  new Request('http://stand.invalid/functions/v1/x', { method: 'POST', headers: { 'content-type': 'application/json', ...(authorization === null ? {} : { authorization }) }, body: '{}' });
const answer = async (r: Response) => ({ status: r.status, body: await r.json() as unknown, cors: r.headers.get('access-control-allow-origin') });
const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const OUTAGE: [string, (init?: RequestInit) => Promise<Response>][] = [
  ['500', json(500, { msg: 'x' })],
  ['502 with a gateway page', async () => new Response('<html></html>', { status: 502 })],
  ['503', json(503, {})],
  ['504', json(504, {})],
  ['429', json(429, { msg: 'x' })],
  ['408', json(408, {})],
  ['no connection', async () => { throw new TypeError('connection refused'); }],
  ['200 that is not JSON', async () => new Response('<html></html>', { status: 200 })],
];
const REFUSAL: [string, (init?: RequestInit) => Promise<Response>][] = [
  ['400', json(400, { msg: 'x' })],
  ['401', json(401, { msg: 'x' })],
  ['403', json(403, { error_code: 'bad_jwt' })],
  ['404', json(404, { msg: 'x' })],
  ['200 for an anonymous user', json(200, { id: '00000000-0000-0000-0000-0000000000a1', is_anonymous: true })],
  ['200 with no user id', json(200, {})],
];

describe('STORY-096 AC6 an Auth outage is "try again", not "signed out"', () => {
  it('STORY-096 AC6 the functions that check a session are all loaded', () => {
    expect(names.length).toBeGreaterThanOrEqual(23);
    expect(names).toContain('redeem-invite');
    expect([...handlers.keys()].sort()).toEqual(names);
  });

  it.each(OUTAGE)('STORY-096 AC6 Auth answers %s: every function answers 503 service_unavailable and does nothing else', async (_label, reply) => {
    auth = reply;
    for (const n of names) {
      calls.length = 0;
      expect(await answer(await handlers.get(n)!(request())), n).toEqual({ status: 503, body: { error: 'service_unavailable' }, cors: '*' });
      expect(calls, n).toEqual(['http://stand.invalid/auth/v1/user']);
    }
  });

  it('STORY-096 AC6 Auth does not answer: the wait is bounded and the answer is 503', async () => {
    auth = (init) => new Promise<Response>((_ok, refuse) => { init?.signal?.addEventListener('abort', () => refuse(new DOMException('aborted', 'AbortError'))); });
    for (const n of names) {
      vi.useFakeTimers();
      calls.length = 0;
      let got: Response | null = null;
      const pending = handlers.get(n)!(request()).then((r) => { got = r; });
      await vi.advanceTimersByTimeAsync(15_000);
      expect(got, `${n} is still waiting for Auth`).not.toBeNull();
      await pending;
      expect((got as unknown as Response).status, n).toBe(503);
      expect(calls, n).toEqual(['http://stand.invalid/auth/v1/user']);
      vi.useRealTimers();
    }
  });

  it.each(REFUSAL)('STORY-096 AC6 Auth answers %s: every function answers 401 unauthorized and does nothing else', async (_label, reply) => {
    auth = reply;
    for (const n of names) {
      calls.length = 0;
      expect(await answer(await handlers.get(n)!(request())), n).toEqual({ status: 401, body: { error: 'unauthorized' }, cors: '*' });
      expect(calls, n).toEqual(['http://stand.invalid/auth/v1/user']);
    }
  });

  it('STORY-096 AC6 with no bearer token every function answers 401 without asking Auth', async () => {
    auth = json(500, {});
    for (const n of names) {
      calls.length = 0;
      expect((await handlers.get(n)!(request(null))).status, n).toBe(401);
      expect(calls, n).toEqual([]);
    }
  });
});
