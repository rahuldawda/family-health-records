import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPictures } from '../src/review/pictures.ts';
import { clearReviewAccess } from '../src/review/access.ts';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const BBOX = [0.1, 0.2, 0.5, 0.05];
function rig() {
  const made: Array<{ terminate: ReturnType<typeof vi.fn> }> = [];
  class FakeWorker {
    terminate = vi.fn();
    postMessage = vi.fn();
    addEventListener = vi.fn();
    constructor() { made.push(this); }
  }
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => PDF.buffer.slice(0) })));
  const api = { sign: vi.fn(async () => ({ ok: true as const, url: 'https://x.invalid/f' })) } as never;
  return { made, pics: createPictures(api, async () => 'tok') };
}
afterEach(() => { vi.unstubAllGlobals(); clearReviewAccess(); });

describe('STORY-014 AC-4 the page worker holds no report after the visit', () => {
  it('STORY-014 AC-4 dispose ends the worker', async () => {
    const r = rig();
    const p = r.pics.crop('d1', 1, BBOX).catch(() => 'failed');
    await vi.waitFor(() => expect(r.made.length).toBe(1));
    await r.pics.dispose();
    expect(r.made[0]!.terminate).toHaveBeenCalledTimes(1);
    expect(await p).toBe('failed');
  });
  it('STORY-014 AC-4 sign-out (the review access is cleared) ends the worker', async () => {
    const r = rig();
    const p = r.pics.crop('d1', 1, BBOX).catch(() => 'failed');
    await vi.waitFor(() => expect(r.made.length).toBe(1));
    clearReviewAccess();
    expect(r.made[0]!.terminate).toHaveBeenCalledTimes(1);
    expect(await p).toBe('failed');
  });
  it('STORY-014 AC-4 a draw that does not finish in time ends the worker', async () => {
    vi.useFakeTimers();
    try {
      const r = rig();
      const p = r.pics.crop('d1', 1, BBOX).catch(() => 'failed');
      await vi.waitFor(() => expect(r.made.length).toBe(1));
      await vi.advanceTimersByTimeAsync(26_000);
      expect(await p).toBe('failed');
      expect(r.made[0]!.terminate).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
});
