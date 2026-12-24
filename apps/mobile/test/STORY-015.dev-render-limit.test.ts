// STORY-015 (S5-B10 on Android, security review SA1): a page that does not finish drawing is given up, and the drawing service is stopped. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import { createPictures, RENDER_MS } from '../src/review/pictures.ts';

describe('STORY-015 a page that does not finish drawing', () => {
  it('STORY-015 is given up after the limit or when the page is left, the service is stopped, and a later try draws again', async () => {
    const stop = vi.fn(async () => {});
    const render = vi.fn(async () => ({ width: 100, height: 140, path: '/data/cache/engine-2.png' }));
    render.mockImplementationOnce(() => new Promise(() => {})).mockImplementationOnce(() => new Promise(() => {}));
    const native = { createTemp: async () => '/data/cache/engine-1.pdf', render, removeTemp: async () => {}, stop };
    const api = { sign: async () => ({ ok: true as const, url: 'https://x.invalid/f' }) } as never;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) })));
    const pictures = createPictures(api, async () => 'tok', () => native, () => '/data/cache');
    vi.useFakeTimers();
    try {
      const late = expect(pictures.wholePage('d1', 1)).rejects.toThrow('failed');
      await vi.advanceTimersByTimeAsync(RENDER_MS);
      await late;
      expect(stop).toHaveBeenCalledTimes(1);
      const left = expect(pictures.wholePage('d1', 1)).rejects.toThrow('failed');
      await vi.advanceTimersByTimeAsync(1);
      pictures.leave('d1', 1);
      await left;
      expect(stop).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
    expect((await pictures.wholePage('d1', 1)).privateDir).toBe('/data/cache');
  });
});
