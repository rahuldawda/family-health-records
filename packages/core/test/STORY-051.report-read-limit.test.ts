// STORY-051 for the Reports screens (STORY-025, STORY-057): every one of their requests ends at the read limit and is then "offline", never an empty list or a missing report.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { READ_TIMEOUT_MS } from '../src/api-fetch.ts';
import { createFamilyApi, type FamilyApi } from '../src/family-api.ts';

const silent = (() => new Promise<Response>(() => {})) as unknown as typeof fetch;

describe('STORY-051 the report screens’ requests with no answer', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it.each([
    ['the list page', (a: FamilyApi) => a.loadReportsPage('t', { profileIds: null, limit: 20 })],
    ['the years', (a: FamilyApi) => a.loadReportYears('t', { profileIds: null })],
    ['the values', (a: FamilyApi) => a.loadReportValues('t', ['d'])],
    ['one report', (a: FamilyApi) => a.loadReport('t', 'd')],
    ['the states Activity needs', (a: FamilyApi) => a.loadReportStates('t', ['d'])],
    ['"Open file"', (a: FamilyApi) => a.signReport('t', 'd')],
  ])('STORY-051 %s is "offline" at the read limit', async (_n, call) => {
    let got: unknown;
    void call(createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: silent })).then((r) => { got = r; });
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS - 1);
    expect(got).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(got).toMatchObject({ ok: false, code: 'offline' });
  });
});
