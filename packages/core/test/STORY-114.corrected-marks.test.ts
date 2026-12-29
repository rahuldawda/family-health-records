// STORY-114 AC6: a saved correction shows "Corrected" at once, also when a read after it fails. Before, a failed read of the ids counted as "none was corrected", and a failed read of the
// values left the old number on the screen without a word (Android job 162249735477, 29 Dec 2026). Made-up values only.
import { describe, expect, it, vi } from 'vitest';
import { REREAD_PAUSES_MS, createCorrectedMarks, createCorrectionsApi, createReportValues, createTrends, readAgain, type ChartReadResult, type ReviewValue } from '../src/index.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const now = () => { const waits: number[] = []; return { waits, wait: async (ms: number) => { waits.push(ms); } }; };
const set = (...ids: string[]) => new Set(ids);

describe('STORY-114 AC6 the marks of a screen', () => {
  it('STORY-114 a value corrected here is marked without asking, and a failed read takes no mark away', async () => {
    const w = now();
    const answers: (ReadonlySet<string> | null)[] = [set(A), null, null, null];
    const marks = createCorrectedMarks({ read: async () => answers.shift() ?? null, wait: w.wait });
    await marks.load();
    marks.saved(B);
    expect([...marks.ids()]).toEqual([A, B]);
    await marks.load();
    expect([...marks.ids()]).toEqual([A, B]);
    expect(w.waits).toEqual([...REREAD_PAUSES_MS]);
  });
  it('STORY-114 a read that throws is tried again, and the second answer counts', async () => {
    const read = vi.fn(async (): Promise<ReadonlySet<string>> => set(A)).mockRejectedValueOnce(new Error('x'));
    const marks = createCorrectedMarks({ read, wait: now().wait });
    const seen = vi.fn(); marks.subscribe(seen);
    await marks.load();
    expect([...marks.ids()]).toEqual([A]);
    expect(read).toHaveBeenCalledTimes(2);
    expect(seen).toHaveBeenCalledTimes(1);
    await marks.load(); // nothing new: nothing is drawn again
    expect(seen).toHaveBeenCalledTimes(1);
  });
  it('STORY-114 an answer from before a save does not take the new mark away', async () => {
    let answer: (s: ReadonlySet<string>) => void = () => {};
    const marks = createCorrectedMarks({ read: () => new Promise((done) => { answer = done; }) });
    const reading = marks.load();
    marks.saved(B);
    answer(set(A)); await reading;
    expect([...marks.ids()].sort()).toEqual([A, B]);
  });
  it('STORY-114 when the screen is gone, a late answer is dropped and no further try is made', async () => {
    let answer: (s: ReadonlySet<string> | null) => void = () => {};
    const read = vi.fn(() => new Promise<ReadonlySet<string> | null>((done) => { answer = done; }));
    const w = now();
    const marks = createCorrectedMarks({ read, wait: w.wait });
    const first = marks.load(); marks.stop(); answer(set(A)); await first;
    expect(marks.ids().size).toBe(0);
    const second = marks.load(); marks.stop(); answer(null); await second;
    expect([read.mock.calls.length, w.waits]).toEqual([2, []]);
  });
  it('STORY-114 the ids that cannot be read, or only in part, are not an empty answer', async () => {
    const api = (fetchFn: typeof fetch) => createCorrectionsApi({ url: 'https://x.test', publishableKey: 'k', fetchFn });
    await expect(api((async () => { throw new TypeError('network'); }) as typeof fetch).correctedIds('t')).rejects.toThrow('corrected_ids_not_read');
    await expect(api((async () => new Response('{}', { status: 503 })) as typeof fetch).correctedIds('t')).rejects.toThrow('corrected_ids_not_read');
    const page = JSON.stringify(Array.from({ length: 1000 }, () => ({ lab_value_id: A })));
    const f = vi.fn(async () => new Response('{}', { status: 503 })).mockResolvedValueOnce(new Response(page, { status: 200 }));
    await expect(api(f as unknown as typeof fetch).correctedIds('t')).rejects.toThrow('corrected_ids_not_read');
  });
});

describe('STORY-114 AC6 the re-read after a correction', () => {
  it('STORY-114 it tries at most three times and gives the last answer', async () => {
    const w = now(); const read = vi.fn(async () => 'bad');
    expect(await readAgain(read, (r) => r === 'good', { wait: w.wait })).toBe('bad');
    expect([read.mock.calls.length, w.waits]).toEqual([3, [1000, 3000]]);
    const once = vi.fn(async () => 'good');
    await readAgain(once, (r) => r === 'good', { wait: w.wait });
    expect(once).toHaveBeenCalledTimes(1);
  });

  const value = (v: string): ReviewValue => ({ id: A, documentId: 'd', profileId: 'p', pageNo: 1, bbox: null, rawText: 'HDL', markerCode: 'HDL_C', valueOriginal: v, unitOriginal: 'mg/dL', valueNormalised: Number(v), unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'digital_pdf', status: 'confirmed', confidence: null, sourceDeleted: false } as unknown as ReviewValue);
  it('STORY-114 the report list: one failed read is made good, three say so, and the old number is gone', async () => {
    const answers = [{ ok: true as const, values: [value('48')] }, { ok: false as const }, { ok: true as const, values: [value('38')] }];
    const ctl = createReportValues(async () => answers.shift() ?? { ok: false }, now().wait);
    await ctl.load('d');
    await ctl.refresh('d');
    expect([ctl.state().status, ctl.state().values[0]!.value]).toEqual(['ready', '38']);
    await ctl.refresh('d');
    expect(ctl.state()).toEqual({ status: 'error', values: [] });
  });
  it('STORY-114 the Trends list: rows that could not be read again are marked as outdated until they are', async () => {
    const good: ChartReadResult = { ok: true, rows: [] };
    const bad: ChartReadResult = { ok: false, status: 503, code: 'failed', messageKey: 'chart.loadFailed' };
    const answers = [good, bad, bad, bad, good];
    const codes: string[] = [];
    const store = createTrends({ read: async () => answers.shift()!, onCode: (c) => codes.push(c), wait: now().wait });
    await store.load('p-1');
    await store.refresh();
    expect(store.state()).toMatchObject({ status: 'ready', outdated: true });
    expect(codes).toEqual(['trends_load_failed']);
    await store.load('p-1');
    expect(store.state()).toMatchObject({ status: 'ready' });
    expect(store.state()).not.toHaveProperty('outdated');
  });
});
