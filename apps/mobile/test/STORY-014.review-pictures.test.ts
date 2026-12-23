import { describe, expect, it, vi } from 'vitest';
import { createPictures } from '../src/review/pictures.ts';

const BBOX = [0.1, 0.2, 0.5, 0.05];
function rig(cache: string, over: { pngDir?: string } = {}) {
  let n = 0;
  const removed: string[] = [];
  const native = { createTemp: vi.fn(async () => `${cache}/engine-${++n}.pdf`), render: vi.fn(async () => ({ width: 100, height: 140, path: `${over.pngDir ?? cache}/engine-${++n}.png` })), removeTemp: vi.fn(async (p: string) => { removed.push(p); }) };
  const api = { sign: vi.fn(async () => ({ ok: true as const, url: 'https://x.invalid/f' })) } as never;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) })));
  return { native, removed, pics: createPictures(api, async () => 'tok', () => native, () => cache) };
}
describe('STORY-014 AC-4 the Android picture files', () => {
  it('STORY-014 AC-4 the private folder is the real cache folder: a picture elsewhere is refused', async () => {
    const ok = rig('/data/cache');
    expect((await ok.pics.crop('d1', 1, BBOX)).privateDir).toBe('/data/cache');
    const bad = rig('/data/cache', { pngDir: '/sdcard/other' });
    await expect(bad.pics.crop('d1', 1, BBOX)).rejects.toThrow();
  });
  it('STORY-014 AC-4 moving to the next report deletes the files of the report before', async () => {
    const r = rig('/data/cache');
    await r.pics.crop('d1', 1, BBOX);
    expect(r.removed).toEqual([]);
    await r.pics.crop('d2', 1, BBOX);
    expect(r.removed.length).toBe(2);
    await r.pics.dispose();
    expect(r.removed.length).toBe(4);
  });
  it('STORY-014 AC-4 a download that finishes after the cleanup is deleted at once', async () => {
    const r = rig('/data/cache');
    const p = r.pics.crop('d1', 1, BBOX);
    await r.pics.dispose();
    await expect(p).rejects.toThrow();
    expect(r.removed.length).toBe(r.native.createTemp.mock.calls.length + r.native.render.mock.calls.length);
  });
});
