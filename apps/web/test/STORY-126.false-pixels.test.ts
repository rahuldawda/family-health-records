// STORY-126, edge case "a browser that alters canvas pixels: pictures are left as they are" (acceptance, qa-lead). Some browsers do that against tracking. The real decoder can't be asked to do it in a browser test, so here
// the canvas is a stand-in: an honest one, one that changes a few dots, and one that gives nothing. What is tested is the app's own way of opening a picture. Synthetic dots only.
import { afterEach, describe, expect, it, vi } from 'vitest';

const WIDTH = 300; const HEIGHT = 700; // higher than one piece of rows, so the pieces have to fit together
const dot = (x: number, y: number, c: number): number => (c === 3 ? 255 : (x * 3 + y * 5 + c * 40) & 255);
type Alter = (data: Uint8ClampedArray) => void;

class FakeImageData { data: Uint8ClampedArray; width: number; height: number; constructor(width: number, height: number) { this.width = width; this.height = height; this.data = new Uint8ClampedArray(width * height * 4); } }
interface Bitmap { width: number; height: number; close: () => void }
/** A browser with a canvas that hands out its dots through `alter`. Counts the pictures that its decoder was given. */
function browser(alter: Alter | null): { decoded: () => number } {
  let decoded = 0;
  class FakeCanvas {
    width: number; height: number; dots: Uint8ClampedArray;
    constructor(width: number, height: number) { this.width = width; this.height = height; this.dots = new Uint8ClampedArray(width * height * 4); }
    getContext(): unknown {
      if (alter === null) return null; const { width, height, dots } = this;
      const set = (x: number, y: number, read: (c: number) => number): void => { if (x < 0 || y < 0 || x >= width || y >= height) return; for (let c = 0; c < 4; c++) dots[(y * width + x) * 4 + c] = read(c); };
      return {
        putImageData: (d: FakeImageData, left: number, top: number) => { for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) set(left + x, top + y, (c) => d.data[(y * d.width + x) * 4 + c]!); },
        drawImage: (b: Bitmap, left: number, top: number) => { for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) set(left + x, top + y, (c) => dot(x, y, c)); },
        getImageData: (left: number, top: number, w: number, h: number) => { const out = new FakeImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) out.data[(y * w + x) * 4 + c] = dots[((top + y) * width + left + x) * 4 + c]!; alter(out.data); return out; },
      };
    }
  }
  vi.stubGlobal('ImageData', FakeImageData); vi.stubGlobal('OffscreenCanvas', FakeCanvas); vi.stubGlobal('createImageBitmap', async (): Promise<Bitmap> => { decoded++; return { width: WIDTH, height: HEIGHT, close: () => undefined }; });
  return { decoded: () => decoded };
}
/** Opens the picture as the editor worker does. The module is loaded anew each time, because it may remember what it found out about the browser. */
async function opened(width = WIDTH, height = HEIGHT): Promise<{ ok: boolean; rows: number; wrong: number }> {
  vi.resetModules(); const { openJpeg } = await import('../src/engines/open-jpeg.ts'); let rows = 0; let wrong = 0;
  const ok = await openJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width, height, (data, n, step) => { for (let y = 0; y < n; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) if (data[(y * width + x) * step + c] !== dot(x, rows + y, c)) wrong++; rows += n; });
  return { ok, rows, wrong };
}

describe('STORY-126 edge: a browser that alters canvas pixels', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('STORY-126 edge: an honest canvas gives every dot of the picture, each in its place (so the tests below can fail)', async () => {
    const b = browser(() => undefined); expect(await opened()).toEqual({ ok: true, rows: HEIGHT, wrong: 0 }); expect(b.decoded()).toBe(1);
  });

  it.each<[string, Alter]>([
    ['every dot a little', (d) => { for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = d[i]! ^ 1; }],
    ['one dot in fifty', (d) => { for (let i = 0; i < d.length; i += 200) d[i] = d[i]! ^ 1; }],
    ['everything to white', (d) => { d.fill(255); }],
  ])('STORY-126 edge: a canvas that changes %s: the picture is not opened, and not one wrong dot is handed on', async (_n, alter) => {
    browser(alter); expect(await opened()).toEqual({ ok: false, rows: 0, wrong: 0 });
  });

  it('STORY-126 edge: a browser without a canvas, or without a decoder: the picture is not opened, and nothing is thrown', async () => {
    browser(null); expect(await opened()).toMatchObject({ ok: false, rows: 0 }); vi.unstubAllGlobals(); expect(await opened()).toMatchObject({ ok: false, rows: 0 });
  });

  it.each([[16_385, 64], [64, 16_385]])('STORY-126 AC6 a picture of %i x %i: the browser is never asked to open it', async (width, height) => {
    const b = browser(() => undefined); expect(await opened(width, height)).toMatchObject({ ok: false, rows: 0 }); expect(b.decoded()).toBe(0);
  });
});
