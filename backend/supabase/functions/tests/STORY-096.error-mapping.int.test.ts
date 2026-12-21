// STORY-096 AC4 (Edge Function handler half) and AC6 (S5-0b): database errors reach clients as codes, and an error thrown inside a handler is answered with a generic body and logged as a code.
// Module under test: backend/supabase/functions/_shared/errors.ts (pure: no Deno global, no console, no network)
//   errorResponseFor(err: unknown): { status: number; body: { error: string } }
//   withErrorBoundary(handler, deps?: { log?: (event: string, fields?: unknown) => void }): (req: Request) => Promise<Response>
// Table (PostgreSQL SQLSTATE in `code`; the raised text is in `message`, row values may be in `details`, `hint`, `message`):
//   23505 and 23503 -> 409 conflict | 23502, 23514, 22P02, 22001, 22003, 22007 -> 400 bad_request | 42501 -> 403 forbidden | 40001, 40P01 -> 503 service_unavailable
//   P0001 (our own `raise exception 'owner_must_transfer'`): the message IS the code when it has the shape [a-z][a-z0-9_]{0,63}, status 409; any other P0001 text -> 500 server_error
//   everything else (PGRST*, unknown, no code, not an object, a thrown string) -> 500 server_error
// The body is always { error: <code> } and nothing else; the logged event is `handler_failed` with { errorCode: <that code> } and nothing else. Contract: docs/testing/s5/S5-0b.md. Synthetic strings only.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { errorResponseFor, withErrorBoundary } from '../_shared/errors.ts';
import { formatLogLine } from '../_shared/log.ts';

const FUNCTIONS = fileURLToPath(new URL('..', import.meta.url));
const SECRET = 'Test Patient A';
const SHAPE = /^[a-z0-9_]{1,64}$/;
const db = (code: string, extra: Record<string, unknown> = {}) => ({
  code, message: `duplicate key value violates unique constraint "profiles_pkey" for ${SECRET}`, details: `Key (full_name)=(${SECRET}) already exists.`, hint: `try another ${SECRET}`, ...extra,
});

describe('STORY-096 AC6 a database error becomes a status and a code, and nothing else', () => {
  it.each([
    ['23505', 409, 'conflict'], ['23503', 409, 'conflict'],
    ['23502', 400, 'bad_request'], ['23514', 400, 'bad_request'], ['22P02', 400, 'bad_request'], ['22001', 400, 'bad_request'], ['22003', 400, 'bad_request'], ['22007', 400, 'bad_request'],
    ['42501', 403, 'forbidden'], ['40001', 503, 'service_unavailable'], ['40P01', 503, 'service_unavailable'],
    ['PGRST116', 500, 'server_error'], ['PGRST301', 500, 'server_error'], ['XX000', 500, 'server_error'], ['unknown', 500, 'server_error'],
  ])('STORY-096 AC6 SQLSTATE %s -> %i %s, with no part of the message, details or hint in the answer', (code, status, error) => {
    const r = errorResponseFor(db(code));
    expect(r).toEqual({ status, body: { error } });
    expect(JSON.stringify(r)).not.toMatch(/Patient|duplicate|pkey|full_name|Key \(/);
  });

  it('STORY-096 AC6 P0001 with one of our own codes keeps the code (409), as the functions already do', () => {
    expect(errorResponseFor({ code: 'P0001', message: 'owner_must_transfer' })).toEqual({ status: 409, body: { error: 'owner_must_transfer' } });
    expect(errorResponseFor({ code: 'P0001', message: 'managed_profiles_remain', detail: '2' })).toEqual({ status: 409, body: { error: 'managed_profiles_remain' } });
  });
  it.each([`${SECRET} is not valid`, 'Hemoglobin 13.2', '', 'x'.repeat(65), 'Owner_Must_Transfer', 'a.b'])('STORY-096 AC6 P0001 with the text %j is not a code of ours: server_error', (message) => {
    expect(errorResponseFor({ code: 'P0001', message })).toEqual({ status: 500, body: { error: 'server_error' } });
  });

  it.each([[null], [undefined], ['a string'], [42], [{}], [[]], [new Error(SECRET)], [{ message: SECRET }], [{ code: 23505 }], [{ code: { nested: SECRET } }]])('STORY-096 AC6 %j is a 500 server_error', (e) => {
    expect(errorResponseFor(e)).toEqual({ status: 500, body: { error: 'server_error' } });
  });
  it('STORY-096 AC6 a getter or proxy that throws, and an inherited code, cannot break or steer the mapping', () => {
    const trap = { get code(): string { throw new Error(SECRET); } };
    expect(errorResponseFor(trap)).toEqual({ status: 500, body: { error: 'server_error' } });
    expect(errorResponseFor(new Proxy({}, { get() { throw new Error(SECRET); }, has() { throw new Error(SECRET); } }))).toEqual({ status: 500, body: { error: 'server_error' } });
    expect(errorResponseFor(Object.create({ code: '23505' }))).toEqual({ status: 500, body: { error: 'server_error' } });
  });
  it('STORY-096 AC6 the body has one key, a code of the shape [a-z0-9_]{1,64}, for every input of the tables above', () => {
    for (const e of [db('23505'), db('22P02'), db('P0001'), { code: 'P0001', message: 'owner_must_transfer' }, null, 'x', new Error(SECRET)]) {
      const { status, body } = errorResponseFor(e);
      expect(Object.keys(body)).toEqual(['error']); expect(body.error).toMatch(SHAPE); expect(status).toBeGreaterThanOrEqual(400); expect(status).toBeLessThan(600);
    }
  });
});

describe('STORY-096 AC4 an error thrown inside a handler: generic answer, one code in the log', () => {
  const req = new Request('https://example.test/fn', { method: 'POST', body: '{}' });
  it('STORY-096 AC4 a normal answer passes through untouched, and the handler is called once with the request', async () => {
    const res = new Response('ok', { status: 201 }); const h = vi.fn(async () => res);
    expect(await withErrorBoundary(h, { log: vi.fn() })(req)).toBe(res);
    expect(h).toHaveBeenCalledTimes(1); expect(h).toHaveBeenCalledWith(req);
  });
  it.each([
    ['a thrown Error with record data', () => { throw new Error(`${SECRET} Hemoglobin 13.2`); }, 500, 'server_error'],
    ['a rejected string', () => Promise.reject(`${SECRET} Hemoglobin 13.2`), 500, 'server_error'],
    ['a database error', () => { throw db('23505'); }, 409, 'conflict'],
    ['a database error of ours', () => { throw { code: 'P0001', message: 'owner_must_transfer' }; }, 409, 'owner_must_transfer'],
  ])('STORY-096 AC4 %s: the answer is {"error": <code>} only, application/json, and one log call with the code', async (_n, thrower, status, error) => {
    const log = vi.fn();
    const res = await withErrorBoundary(thrower as never, { log })(req);
    expect(res.status).toBe(status);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.text()).toBe(JSON.stringify({ error }));
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('handler_failed', { errorCode: error });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Patient|Hemoglobin|13\.2|duplicate/);
    expect(formatLogLine('handler_failed', log.mock.calls[0]![1])).toBe(JSON.stringify({ event: 'handler_failed', errorCode: error }));
  });
  it('STORY-096 AC4 a failing logger does not change the answer, and nothing is printed', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const res = await withErrorBoundary(async () => { throw new Error(SECRET); }, { log: () => { throw new Error(SECRET); } })(req);
    expect([res.status, await res.text()]).toEqual([500, '{"error":"server_error"}']);
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-096 AC4 a synchronous throw and an async rejection behave the same', async () => {
    const a = await withErrorBoundary((() => { throw new Error(SECRET); }) as never, { log: vi.fn() })(req);
    const b = await withErrorBoundary(async () => { throw new Error(SECRET); }, { log: vi.fn() })(req);
    expect([a.status, await a.text()]).toEqual([b.status, await b.text()]);
  });
});

describe('STORY-096 AC4 and AC6 every Edge Function is behind the boundary, and none builds an answer from error text', () => {
  const dirs = readdirSync(FUNCTIONS).filter((d) => !['_shared', 'tests'].includes(d) && statSync(join(FUNCTIONS, d)).isDirectory());
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'tests' ? [] : walk(p)) : /\.ts$/.test(n) ? [p] : []; });
  it('STORY-096 AC4 there are functions to check', () => { expect(dirs.length).toBeGreaterThanOrEqual(25); });
  it.each(dirs)('STORY-096 AC4 %s serves its handler through withErrorBoundary from ../_shared/errors.ts', (d) => {
    const t = readFileSync(join(FUNCTIONS, d, 'index.ts'), 'utf8');
    expect(t).toMatch(/import\s*\{[^}]*\bwithErrorBoundary\b[^}]*\}\s*from\s*['"]\.\.\/_shared\/errors\.ts['"]/);
    expect(t).toMatch(/Deno\.serve\(\s*withErrorBoundary\(/);
  });
  it('STORY-096 AC6 no handler or shared module puts an error message, detail, hint or stack into a response body or a log call', () => {
    const files = [...dirs.flatMap((d) => walk(join(FUNCTIONS, d))), ...walk(join(FUNCTIONS, '_shared'))].filter((f) => !/_shared\/(errors|rest|log)\.ts$/.test(f));
    const bad: string[] = [];
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const m of t.matchAll(/(?:json|fail|respond)\s*\([^;]*?\b(?:\w+\.)?(message|details?|hint|stack)\b/g)) bad.push(`${f.slice(FUNCTIONS.length)}: ${m[0].slice(0, 80)}`);
      for (const m of t.matchAll(/\blog\s*\([^;]*?\.(message|details?|hint|stack)\b/g)) bad.push(`${f.slice(FUNCTIONS.length)}: ${m[0].slice(0, 80)}`);
    }
    expect(bad).toEqual([]);
  });
});
