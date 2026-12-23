// STORY-057 AC-6 "Download file" (web): the file is fetched past the cache, saved by an ordinary download from this page, and the browser keeps no copy of it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveReportFile } from '../src/reports/save-report.ts';

const LINK = 'https://files.example.test/obj?sig=1';
interface Anchor { href: string; download: string; rel: string; style: { display: string }; click: () => void; remove: () => void; target?: string }
let anchors: Anchor[]; let clicked: string[]; let made: Blob[]; let revoked: string[];
const answer = (ok: boolean, type = 'application/pdf') => vi.fn(async (_u: string, _i: RequestInit) => ({ ok, blob: async () => new Blob(['%PDF-'], { type }) }) as unknown as Response);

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
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => { stop.abort(); return new Blob(['x']); } })));
    await saveReportFile(LINK, stop.signal);
    expect(made).toEqual([]);
    expect(clicked).toEqual([]);
  });
});
