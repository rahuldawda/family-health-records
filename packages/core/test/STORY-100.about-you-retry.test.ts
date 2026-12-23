// STORY-100: the check behind the sign-in gate is a read, so a server 500 is asked once more before the person is shown "could not load". Found in CI (web-e2e, WebKit): the local
// edge runtime answered 500 WorkerAlreadyRetired without running the function, and Home was never reached.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const good = () => new Response(JSON.stringify({ full_name: 'A', date_of_birth: null, confirmed: true }), { status: 200 });
const retired = () => new Response(JSON.stringify({ code: 'Internal Server Error', message: 'Request failed due to an internal server error' }), { status: 500 });
function api(...answers: (() => Response)[]) {
  let calls = 0;
  const fetchFn = (async () => { const a = answers[Math.min(calls, answers.length - 1)]!; calls++; return a(); }) as typeof fetch;
  return { family: createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn, startupTimeoutMs: 10_000 }), calls: () => calls };
}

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
  it.each([401, 404, 429, 503])('STORY-100 a %i is not asked again', async (status) => {
    const a = api(() => new Response('{"error":"no"}', { status }), good);
    expect(await a.family.getAboutYou('t')).toMatchObject({ ok: false, status });
    expect(a.calls()).toBe(1);
  });
});
