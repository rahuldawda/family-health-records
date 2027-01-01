// STORY-100: the check behind the sign-in gate is a read, so a server 500 is asked once more before the person is shown "could not load". Found in CI (web-e2e, WebKit): the local
// edge runtime answered 500 WorkerAlreadyRetired without running the function, and Home was never reached. On 1 Jan 2027 an emulator stopped there after one ask that was not answered with a 500, so no answer, an answer that is not one
// and every other server error are asked once more too, when they came soon. The status and how long it took are logged, and nothing else.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const good = () => new Response(JSON.stringify({ full_name: 'A', date_of_birth: null, confirmed: true }), { status: 200 });
const retired = () => new Response(JSON.stringify({ code: 'Internal Server Error', message: 'Request failed due to an internal server error' }), { status: 500 });
function api(...answers: (() => Response)[]) {
  let calls = 0;
  const fetchFn = (async () => { const a = answers[Math.min(calls, answers.length - 1)]!; calls++; return a(); }) as typeof fetch;
  return { family: createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn, startupTimeoutMs: 10_000 }), calls: () => calls };
}

let lines: string[] = [];
beforeEach(() => { lines = []; vi.spyOn(console, 'info').mockImplementation((l: string) => { lines.push(l); }); });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('STORY-100 the sign-in gate read after a server error', () => {
  it('STORY-100 a 500 followed by the answer is the answer, after two calls', async () => {
    const a = api(retired, good);
    expect(await a.family.getAboutYou('t')).toMatchObject({ ok: true, about: { confirmed: true } });
    expect(a.calls()).toBe(2);
  });
  it('STORY-100 a 500 twice is a failure, and it is not asked a third time', async () => {
    const a = api(retired, retired, good);
    expect(await a.family.getAboutYou('t')).toMatchObject({ ok: false, status: 500 });
    expect(a.calls()).toBe(2);
  });
  it.each([401, 403, 404, 429])('STORY-100 a %i is not asked again', async (status) => {
    const a = api(() => new Response('{"error":"no"}', { status }), good);
    expect(await a.family.getAboutYou('t')).toMatchObject({ ok: false, status });
    expect(a.calls()).toBe(1);
  });
  const dropped = (): Response => { throw new TypeError('Network request failed'); };
  const broken: [string, () => Response, number][] = [
    ['a 503 with an empty body', () => new Response('', { status: 503 }), 503], ['a 502', () => new Response('<html>', { status: 502 }), 502], ['a dropped connection', dropped, 0], ['a 200 that was cut', () => new Response('{"full_', { status: 200 }), 200],
  ];
  it.each(broken)('STORY-100 %s is asked once more, and only once', async (_name, answer, status) => {
    const a = api(answer, good);
    expect(await a.family.getAboutYou('t')).toMatchObject({ ok: true, about: { confirmed: true } });
    expect(a.calls()).toBe(2);
    const b = api(answer, answer, good);
    expect(await b.family.getAboutYou('t')).toMatchObject({ ok: false });
    expect(b.calls()).toBe(2);
    expect(lines).toHaveLength(3);
    for (const l of lines) expect(JSON.parse(l)).toEqual({ event: 'gate_about_failed', count: status, durationMs: expect.any(Number) as unknown });
  });
  it.each(broken)('STORY-088 STORY-100 the deletion status, read before it: %s is asked once more', async (_name, answer, status) => {
    const none = () => new Response('{"state":"none"}', { status: 200 });
    const a = api(answer, none);
    expect(await a.family.deletionStatus('t')).toEqual({ state: 'none' });
    expect(a.calls()).toBe(2);
    expect(await api(answer, answer, none).family.deletionStatus('t')).toBeNull();
    expect(JSON.parse(lines[0]!)).toEqual({ event: 'gate_deletion_failed', count: status, durationMs: expect.any(Number) as unknown });
  });
  it('STORY-100 STORY-051 a failure that took long is not asked again, but for a 500: the person is waiting', async () => {
    vi.useFakeTimers();
    const late = (r: () => Response) => () => { vi.advanceTimersByTime(3_000); return r(); };
    const a = api(late(() => new Response('', { status: 503 })), good);
    expect(await a.family.getAboutYou('t')).toMatchObject({ ok: false, status: 503 });
    expect(a.calls()).toBe(1);
    expect(lines).toEqual(['{"event":"gate_about_failed","count":503,"durationMs":3000}']);
    const b = api(late(retired), good);
    expect(await b.family.getAboutYou('t')).toMatchObject({ ok: true });
  });
});
