// STORY-014 AC-4 (security review of #125, L1 and L2): nothing of a report is handled after the review is left or the person signs out, and a download that is given up is aborted.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPictures } from '../src/review/pictures.ts';
import { clearReviewAccess } from '../src/review/access.ts';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const BBOX = [0.1, 0.2, 0.5, 0.05];
const response = { ok: true, status: 200, arrayBuffer: async () => PDF.buffer.slice(0) };
const later = <T>() => { let done!: (v: T) => void; const promise = new Promise<T>((r) => { done = r; }); return { promise, done }; };
const tick = () => new Promise((r) => setTimeout(r, 0));

function rig() {
  const workers: unknown[] = [];
  class FakeWorker { terminate = vi.fn(); postMessage = vi.fn(); addEventListener = vi.fn(); constructor() { workers.push(this); } }
  vi.stubGlobal('Worker', FakeWorker);
  const download = later<typeof response>();
  const fetched = vi.fn((_url: string, _init: RequestInit) => download.promise);
  vi.stubGlobal('fetch', fetched);
  const link = { ok: true as const, url: 'https://x.invalid/f' };
  const sign = vi.fn(async () => link);
  return { workers, download, fetched, sign, link, pics: createPictures({ sign } as never, async () => 'tok') };
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearReviewAccess(); });

describe('STORY-014 AC-4 nothing is handled after the review is left', () => {
  for (const [name, ask] of [['crop', 'crop'], ['whole page', 'wholePage']] as const) {
    it(`STORY-014 AC-4 ${name}: a report that finishes downloading after dispose is not handed to a worker`, async () => {
      const r = rig();
      const p = r.pics[ask]('d1', 1, BBOX).catch(() => 'failed');
      await vi.waitFor(() => expect(r.fetched).toHaveBeenCalledTimes(1));
      r.pics.dispose();
      r.download.done(response);
      expect(await p).toBe('failed');
      await tick();
      expect(r.workers).toHaveLength(0);
    });
    it(`STORY-014 AC-4 ${name} asked for after dispose: no new link and no download`, async () => {
      const r = rig();
      r.pics.dispose();
      await expect(r.pics[ask]('d1', 1, BBOX)).rejects.toThrow();
      expect(r.sign).not.toHaveBeenCalled();
      expect(r.fetched).not.toHaveBeenCalled();
    });
  }
  it('STORY-014 AC-4 dispose aborts the download in flight', async () => {
    const r = rig();
    void r.pics.crop('d1', 1, BBOX).catch(() => undefined);
    await vi.waitFor(() => expect(r.fetched).toHaveBeenCalledTimes(1));
    r.pics.dispose();
    expect(r.fetched.mock.calls[0]![1].signal?.aborted).toBe(true);
  });
  it('STORY-014 AC-4 a link that arrives after dispose is not used', async () => {
    const r = rig();
    const link = later<typeof r.link>();
    r.sign.mockImplementation(() => link.promise);
    const p = r.pics.crop('d1', 1, BBOX).catch(() => 'failed');
    await vi.waitFor(() => expect(r.sign).toHaveBeenCalledTimes(1));
    r.pics.dispose();
    link.done(r.link);
    expect(await p).toBe('failed');
    await tick();
    expect(r.fetched).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-4 a download that times out is aborted', async () => {
    vi.useFakeTimers();
    const r = rig();
    const p = r.pics.crop('d1', 1, BBOX).catch((e: unknown) => (e as { kind: string }).kind);
    await vi.advanceTimersByTimeAsync(21_000);
    expect(await p).toBe('offline');
    expect(r.fetched.mock.calls[0]![1].signal?.aborted).toBe(true);
  });
});
