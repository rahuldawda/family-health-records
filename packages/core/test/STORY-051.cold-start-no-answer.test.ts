// STORY-051: a phone whose network is half up (airplane mode just toggled, weak signal, a captive Wi-Fi) sends requests that are never answered. React Native's Android client sets no
// timeout of its own (OkHttpClientProvider.kt: connect, read and write 0), so an app start that waits for such a request never reaches Home and its emergency card.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSIONS } from '../src/consent-versions.ts';
import { createDisclaimerAck } from '../src/disclaimer-ack.ts';
import { createFamilyApi } from '../src/family-api.ts';

const V = CONSENT_VERSIONS.disclaimer;
const ME = '00000000-0000-4000-8000-000000000001';
const LIMIT = 10_000;

/** A request nobody answers: it ends only if the caller aborts it, as React Native's fetch does. */
const silent = (calls: string[]) => ((url: string, init?: RequestInit) => {
  calls.push(url);
  return new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); });
}) as unknown as typeof fetch;

const api = (calls: string[]) => createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: silent(calls), startupTimeoutMs: LIMIT });

/** The answer after `ms` of fake time, or 'still waiting'. */
async function after<T>(p: Promise<T>, ms: number): Promise<T | 'still waiting'> {
  let out: T | 'still waiting' = 'still waiting';
  void p.then((v) => { out = v; });
  await vi.advanceTimersByTimeAsync(ms);
  return out;
}

function ack(o: { confirmed: boolean; calls: string[] }) {
  const family = api(o.calls);
  return createDisclaimerAck({
    version: V,
    readQueue: async () => null, writeQueue: async () => {}, removeQueue: async () => {},
    localFlag: { get: async () => o.confirmed, set: async () => {} },
    token: async () => 'token',
    read: (t, a, v) => family.myDisclaimerAcks(t, a, v),
    send: (t, v) => family.recordDisclaimerAck(t, v),
    now: () => '2026-12-23T00:00:00.000Z',
  });
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('STORY-051 app start when the server never answers', () => {
  it('STORY-051 every read the app start waits for ends as "could not be read"', async () => {
    const a = api([]);
    expect(await after(a.deletionStatus('t'), LIMIT)).toBeNull();
    expect(await after(a.getAboutYou('t'), LIMIT)).toMatchObject({ ok: false });
    expect(await after(a.readUiMode('t', ME), LIMIT)).toBeNull();
    expect(await after(a.myDisclaimerAcks('t', ME, V), LIMIT)).toBeNull();
    expect(await after(a.recordDisclaimerAck('t', V), LIMIT)).toBe('offline');
  });

  it('STORY-051 a phone that already confirmed the disclaimer is let through at once, with no request', async () => {
    const calls: string[] = [];
    expect(await after(ack({ confirmed: true, calls }).due(ME), 0)).toBe(false);
    expect(calls).toEqual([]);
  });

  it('STORY-051 a phone with no confirmation gets the step after the limit, not a spinner for ever', async () => {
    expect(await after(ack({ confirmed: false, calls: [] }).due(ME), LIMIT)).toBe(true);
  });

  it('STORY-051 the full check (About and disclaimer) also ends, and the local confirmation stands', async () => {
    expect(await after(ack({ confirmed: true, calls: [] }).check(ME), LIMIT)).toEqual({ needed: false, agreedAt: null });
  });
});
