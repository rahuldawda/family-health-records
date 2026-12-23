// STORY-014, STORY-051: the requests of "Values to check" end at the app's read limit and are then "offline", never an endless "Loading" or an empty list.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { READ_TIMEOUT_MS } from '../src/api-fetch.ts';
import { createReviewApi, type ReviewApi } from '../src/review/api.ts';

const ID = '00000000-0000-4000-8000-000000000001';
const silent = (() => new Promise<Response>(() => {})) as unknown as typeof fetch;

describe('STORY-014 the requests of "Values to check" with no answer', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it.each([
    ['the list', (a: ReviewApi) => a.load('t', ID)],
    ['the count on Home', (a: ReviewApi) => a.counts('t', ID)],
    ['"is it still waiting?"', (a: ReviewApi) => a.stillWaiting('t', ID)],
    ['the link to the report', (a: ReviewApi) => a.sign('t', ID)],
  ])('STORY-014 %s is "offline" at the read limit', async (_n, call) => {
    let got: unknown;
    void call(createReviewApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: silent })).then((r) => { got = r; });
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS - 1);
    expect(got).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(got).toMatchObject({ ok: false, code: 'offline' });
  });

  it('STORY-014 a save keeps its own limit and is a "network" answer after it', async () => {
    const aborting = ((_u: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))); })) as unknown as typeof fetch;
    let got: unknown;
    void createReviewApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: aborting }).answer('t', ID, { verification_status: 'confirmed' } as never, { timeoutMs: 1000 }).then((r) => { got = r; });
    await vi.advanceTimersByTimeAsync(999);
    expect(got).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(got).toEqual({ ok: false, kind: 'network' });
  });
});
