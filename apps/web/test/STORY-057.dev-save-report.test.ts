// STORY-057 AC-6 "Download file" (web): the file is fetched past the cache, saved by an ordinary download from this page, and the browser keeps no copy of it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveReportFile } from '../src/reports/save-report.ts';

const LINK = 'https://files.example.test/obj?sig=1';
interface Anchor { href: string; download: string; rel: string; style: { display: string }; click: () => void; remove: () => void; target?: string }
let anchors: Anchor[]; let clicked: string[]; let made: Blob[]; let revoked: string[];
const answer = (ok: boolean, type = 'application/pdf') => vi.fn(async (_u: string, _i: RequestInit) => new Response('%PDF-', { status: ok ? 200 : 403, headers: { 'content-type': type } }));

beforeEach(() => {
  anchors = []; clicked = []; made = []; revoked = [];
  vi.useFakeTimers();
  vi.stubGlobal('document', { createElement: () => { const a: Anchor = { href: '', download: '', rel: '', style: { display: '' }, click: () => { clicked.push(a.href); }, remove: () => {} }; anchors.push(a); return a; }, body: { append: () => {} } });
  vi.stubGlobal('window', { open: () => { throw new Error('no tab may open'); } });
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { made.push(b as Blob); return `blob:app/${made.length}`; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { revoked.push(u); });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('STORY-057 AC-6 save the report file', () => {
  it('STORY-057 AC-6 one GET with no-store, no cookie and no referrer; saved under a name with no personal words; no tab', async () => {
    const f = answer(true);
    vi.stubGlobal('fetch', f);
    await saveReportFile(LINK, new AbortController().signal);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]![0]).toBe(LINK);
    expect(f.mock.calls[0]![1]).toMatchObject({ cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(clicked).toEqual(['blob:app/1']);
    expect(anchors[0]!.download).toBe('document.pdf');
    expect(anchors[0]!.target).toBeUndefined();
  });
  it('STORY-057 AC-6 the name follows the file: jpg, png, webp', async () => {
    for (const [type, name] of [['image/jpeg', 'document.jpg'], ['image/png', 'document.png'], ['image/webp', 'document.webp']] as const) {
      vi.stubGlobal('fetch', answer(true, type));
      await saveReportFile(LINK, new AbortController().signal);
      expect(anchors.at(-1)!.download).toBe(name);
    }
  });
  it('STORY-057 AC-6 the object URL is revoked after a minute, so the page holds no copy', async () => {
    vi.stubGlobal('fetch', answer(true));
    await saveReportFile(LINK, new AbortController().signal);
    vi.advanceTimersByTime(59_000);
    expect(revoked).toEqual([]);
    vi.advanceTimersByTime(1_000);
    expect(revoked).toEqual(['blob:app/1']);
  });
  it('STORY-057 AC-6 a refused or expired link throws and saves nothing', async () => {
    vi.stubGlobal('fetch', answer(false));
    await expect(saveReportFile(LINK, new AbortController().signal)).rejects.toThrow();
    expect(made).toEqual([]);
    expect(clicked).toEqual([]);
  });
  it('STORY-057 AC-6 the screen was left while the file came: nothing is saved', async () => {
    const stop = new AbortController();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({ pull(c) { stop.abort(); c.enqueue(new Uint8Array([1])); c.close(); } }))));
    await saveReportFile(LINK, stop.signal).catch(() => {});
    expect(made).toEqual([]);
    expect(clicked).toEqual([]);
  });

  // security W2: no fixed total time, only a connection that has gone quiet is given up.
  const slow = (chunks: number, gapMs: number) => {
    const seen: { signal?: AbortSignal } = {};
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i: RequestInit) => {
      seen.signal = i.signal!;
      let sent = 0;
      return new Response(new ReadableStream({
        start(c) { i.signal!.addEventListener('abort', () => c.error(new Error('aborted'))); },
        pull(c) { return new Promise<void>((done) => { if (sent === chunks) { c.close(); done(); return; } setTimeout(() => { if (!i.signal!.aborted) { sent += 1; c.enqueue(new Uint8Array([sent])); } done(); }, gapMs); }); },
      }), { headers: { 'content-type': 'application/pdf' } });
    }));
    return seen;
  };
  it('STORY-057 AC-6 30 seconds without a byte: given up, nothing saved', async () => {
    const seen = slow(2, 40_000);
    const out = saveReportFile(LINK, new AbortController().signal).then(() => 'saved', () => 'failed');
    await vi.advanceTimersByTimeAsync(29_999);
    expect(seen.signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await out).toBe('failed');
    expect(made).toEqual([]);
  });
  it('STORY-057 AC-6 a link that never answers is given up after 30 seconds', async () => {
    vi.stubGlobal('fetch', vi.fn((_u: string, i: RequestInit) => new Promise((_ok, no) => { i.signal!.addEventListener('abort', () => no(new Error('aborted'))); })));
    const out = saveReportFile(LINK, new AbortController().signal).then(() => 'saved', () => 'failed');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await out).toBe('failed');
  });
  it('STORY-057 AC-6 a slow file that keeps coming is saved, however long it takes', async () => {
    slow(10, 25_000);
    const out = saveReportFile(LINK, new AbortController().signal).then(() => 'saved', () => 'failed');
    await vi.advanceTimersByTimeAsync(260_000);
    expect(await out).toBe('saved');
    expect(made[0]!.size).toBe(10);
    expect(anchors[0]!.download).toBe('document.pdf');
  });
  it('STORY-057 AC-6 no longer wanted when the last byte is in (the sign-in could not be read): it fails, nothing saved', async () => {
    vi.stubGlobal('fetch', answer(true));
    await expect(saveReportFile(LINK, new AbortController().signal, async () => false)).rejects.toThrow();
    expect(made).toEqual([]);
    expect(clicked).toEqual([]);
  });
});
