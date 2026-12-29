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
  /** A read that answers when the test says so. */
  const held = <T,>() => { const open: ((v: T) => void)[] = []; return { read: () => new Promise<T>((done) => { open.push(done); }), answer: async (v: T) => { open.shift()!(v); await new Promise((done) => setTimeout(done, 0)); } }; };
  type ListAnswer = { ok: true; values: ReviewValue[] } | { ok: false };
  it('STORY-114 the report list: the old number is marked as being read again; one failed read is made good', async () => {
    const h = held<ListAnswer>();
    const ctl = createReportValues(h.read, now().wait);
    void ctl.load('d'); await h.answer({ ok: true, values: [value('48')] });
    void ctl.refresh('d');
    expect(ctl.state()).toMatchObject({ status: 'ready', rereading: true });
    await h.answer({ ok: false });
    expect(ctl.state()).toMatchObject({ status: 'ready', rereading: true });
    await h.answer({ ok: true, values: [value('38')] });
    expect(ctl.state()).toEqual({ status: 'ready', values: [expect.objectContaining({ value: '38' })] });
  });
  it('STORY-114 the report list: three failed reads say so, the old number is gone, and "Try again" ends it', async () => {
    let ok = true;
    const ctl = createReportValues(async () => (ok ? { ok: true, values: [value('48')] } : { ok: false }), now().wait);
    await ctl.load('d');
    ok = false; await ctl.refresh('d');
    expect(ctl.state()).toEqual({ status: 'error', values: [], afterChange: true });
    await ctl.load('d');
    expect(ctl.state()).toEqual({ status: 'error', values: [], afterChange: true }); // the heading stays while it is tried again
    ok = true; await ctl.load('d');
    expect(ctl.state()).not.toHaveProperty('afterChange');
  });
  const good = (v = '48'): ChartReadResult => ({ ok: true, rows: [{ id: A, profile_id: 'p-1', marker_code: 'HDL_C', value_original: v, value_normalised: Number(v), unit_original: 'mg/dL', unit_normalised: 'mg/dL', taken_on: '2026-06-14' } as never] });
  const bad = (code: 'failed' | 'offline'): ChartReadResult => ({ ok: false, status: code === 'offline' ? 0 : 503, code, messageKey: 'chart.loadFailed' });
  it.each(['failed', 'offline'] as const)('STORY-114 the Trends values: marked while they are read again, and when that was not possible (%s)', async (code) => {
    const h = held<ChartReadResult>(); const codes: string[] = [];
    const store = createTrends({ read: h.read, onCode: (c) => codes.push(c), wait: now().wait });
    void store.load('p-1'); await h.answer(good());
    expect(store.state()).not.toHaveProperty('reread');
    void store.refresh();
    expect(store.state()).toMatchObject({ status: 'ready', reread: 'reading' });
    for (let i = 0; i < 3; i++) await h.answer(bad(code));
    expect(store.state()).toMatchObject({ status: 'ready', reread: code });
    expect(codes).toEqual(['trends_load_failed']);
    void store.refresh();
    expect(store.state()).toMatchObject({ reread: 'again' }); // the old number is off the screen, and stays off
    void store.refresh();
    expect(store.state()).toMatchObject({ reread: 'again' });
    await h.answer(good('48')); await h.answer(good('38'));
    expect(store.state()).toMatchObject({ status: 'ready', rows: [{ value_original: '38' }] });
    expect(store.state()).not.toHaveProperty('reread');
  });
  it('STORY-114 two corrections one after the other: the first re-read ends only when the newest values are there', async () => {
    const h = held<ChartReadResult>(); const store = createTrends({ read: h.read, wait: now().wait });
    void store.load('p-1'); await h.answer(good());
    const ended: string[] = [];
    void store.refresh().then(() => ended.push('first'));
    void store.refresh().then(() => ended.push('second'));
    await h.answer(good('48'));
    expect(ended).toEqual([]);
    expect(store.state()).toMatchObject({ reread: 'reading' });
    await h.answer(good('38'));
    expect(ended.sort()).toEqual(['first', 'second']);
    expect(store.state()).toMatchObject({ rows: [{ value_original: '38' }] });

    const l = held<ListAnswer>(); const ctl = createReportValues(l.read, now().wait);
    void ctl.load('d'); await l.answer({ ok: true, values: [value('48')] });
    void ctl.refresh('d').then(() => ended.push('list')); void ctl.refresh('d');
    await l.answer({ ok: true, values: [value('48')] });
    expect(ended).not.toContain('list');
    await l.answer({ ok: true, values: [value('38')] });
    expect(ended).toContain('list');
  });
  it('STORY-114 another person is chosen during the re-read: it ends, and nothing of the first person comes back', async () => {
    const h = held<ChartReadResult>(); const store = createTrends({ read: h.read, wait: now().wait });
    void store.load('p-1'); await h.answer(good());
    const re = store.refresh();
    void store.load('p-2');
    await h.answer(good('38')); await h.answer({ ok: true, rows: [] });
    await re;
    expect(store.state()).toEqual({ status: 'ready', personId: 'p-2', rows: [], series: [], dropped: 0 });
  });
});
