import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi, DUPLICATE_CHECK_MS } from '../src/family-api.ts';
import { pickWarning, warningView, type Match } from '../src/extraction/duplicates.ts';

afterEach(() => { vi.useRealTimers(); });

describe('STORY-009 AC2 edge: the check has a time limit', () => {
  it('STORY-009 AC2 a stalled check ends as { ok: false } after the limit, and the request is a POST with no cache option', async () => {
    vi.useFakeTimers();
    let init: RequestInit | undefined;
    const fetchFn = ((_u: string, i: RequestInit) => { init = i; return new Promise((_res, rej) => { i.signal?.addEventListener('abort', () => rej(new TypeError('aborted'))); }); }) as unknown as typeof fetch;
    const api = createFamilyApi({ url: 'https://x.example', publishableKey: 'k', fetchFn });
    const p = api.findDuplicateDocuments('tok', ['a'.repeat(64)]);
    await vi.advanceTimersByTimeAsync(DUPLICATE_CHECK_MS + 1);
    await expect(p).resolves.toEqual({ ok: false });
    expect(init?.method).toBe('POST'); expect(init).not.toHaveProperty('cache');
  });
});

describe('STORY-009 AC4 a Trash day already past is not written', () => {
  const bin: Match = { documentId: 'd', profileId: 'p1', docDate: null, savedOn: '2026-11-01', inTrash: true, deletedAt: '2026-11-01T00:00:00Z' };
  const o = { chosenProfileId: 'p1', knownProfileIds: ['p1'] };
  it('STORY-009 AC4 with today after the purge day the sentence has no date; before it, it has', () => {
    const picked = pickWarning([bin], o);
    expect(warningView(picked, { chosenProfileId: 'p1', nameOf: () => 'Asha', today: '2026-12-22' })?.key).toBe('trashNoDate');
    expect(warningView(picked, { chosenProfileId: 'p1', nameOf: () => 'Asha', today: '2026-11-20' })?.key).toBe('trash');
  });
});
