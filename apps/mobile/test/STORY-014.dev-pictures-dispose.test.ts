// STORY-014 AC-4 (security review of #125, L1 and L2, the Android counterpart): after the review is left no link is asked for and no copy of a report is written, and a download that is given up is aborted.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPictures } from '../src/review/pictures.ts';

const BBOX = [0.1, 0.2, 0.5, 0.05];
const response = { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) };
const later = <T>() => { let done!: (v: T) => void; const promise = new Promise<T>((r) => { done = r; }); return { promise, done }; };
const tick = () => new Promise((r) => setTimeout(r, 0));

function rig() {
  const native = { createTemp: vi.fn(async () => '/data/cache/engine-1.pdf'), render: vi.fn(async () => ({ width: 100, height: 140, path: '/data/cache/engine-2.png' })), removeTemp: vi.fn(async () => {}) };
  const download = later<typeof response>();
  const fetched = vi.fn((_url: string, _init: RequestInit) => download.promise);
  vi.stubGlobal('fetch', fetched);
  const link = { ok: true as const, url: 'https://x.invalid/f' };
  const sign = vi.fn(async () => link);
  return { native, download, fetched, sign, link, pics: createPictures({ sign } as never, async () => 'tok', () => native, () => '/data/cache') };
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('STORY-014 AC-4 nothing is handled after the review is left (Android)', () => {
  it('STORY-014 AC-4 a report that finishes downloading after dispose is never written to the phone', async () => {
    const r = rig();
    const p = r.pics.crop('d1', 1, BBOX).catch(() => 'failed');
    await vi.waitFor(() => expect(r.fetched).toHaveBeenCalledTimes(1));
    await r.pics.dispose();
    r.download.done(response);
    expect(await p).toBe('failed');
    await tick();
    expect(r.native.createTemp).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-4 crop asked for after dispose: no new link and no download', async () => {
    const r = rig();
    await r.pics.dispose();
    await expect(r.pics.crop('d1', 1, BBOX)).rejects.toThrow();
    expect(r.sign).not.toHaveBeenCalled();
    expect(r.fetched).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-4 dispose aborts the download in flight', async () => {
    const r = rig();
    void r.pics.crop('d1', 1, BBOX).catch(() => undefined);
    await vi.waitFor(() => expect(r.fetched).toHaveBeenCalledTimes(1));
    await r.pics.dispose();
    expect(r.fetched.mock.calls[0]![1].signal?.aborted).toBe(true);
  });
  it('STORY-014 AC-4 a link that arrives after dispose is not used', async () => {
    const r = rig();
    const link = later<typeof r.link>();
    r.sign.mockImplementation(() => link.promise);
    const p = r.pics.crop('d1', 1, BBOX).catch(() => 'failed');
    await vi.waitFor(() => expect(r.sign).toHaveBeenCalledTimes(1));
    await r.pics.dispose();
    link.done(r.link);
    expect(await p).toBe('failed');
    await tick();
    expect(r.fetched).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-4 a download that does not finish in time is aborted and reads as offline', async () => {
    vi.useFakeTimers();
    const r = rig();
    const p = r.pics.crop('d1', 1, BBOX).catch((e: unknown) => (e as { kind: string }).kind);
    let kind: string | null = null;
    void p.then((k) => { kind = k as string; });
    await vi.advanceTimersByTimeAsync(21_000);
    expect(r.fetched.mock.calls[0]![1].signal?.aborted).toBe(true);
    r.download.done(response); // a client that ignores the abort: the late bytes are still dropped
    await vi.advanceTimersByTimeAsync(0);
    expect(kind).toBe('offline');
    expect(r.native.createTemp).not.toHaveBeenCalled();
  });
});
