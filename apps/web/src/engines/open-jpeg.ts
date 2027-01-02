// STORY-126 (ADR-015): how the editor worker opens a JPEG picture of a PDF: with the browser's own decoder (createImageBitmap and an OffscreenCanvas), which needs no wasm, no address and no change of the CSP. Everything else
// about a picture is core's (pdf/picture-rows.ts). The bytes come from a file nobody vouches for: they go to the decoder that shows every picture on the web, in a worker that holds no session and can be ended.
import type { ReadJpeg } from '@fhr/core/pdf/picture-rows';

const ROWS = 256; // rows copied out at a time: the canvas is as wide as the picture and no higher than this
const MAX_SIDE = 16_384; // the widest canvas of Safari
const canvasOf = (width: number, height: number) => new OffscreenCanvas(width, height).getContext('2d', { alpha: false, willReadFrequently: true });

/** Some browsers hand out false pixels against tracking. Then no picture may be written from them: what is painted must be what is read. */
let honest: boolean | null = null;
function readsTrue(): boolean {
  if (honest !== null) return honest;
  const c = canvasOf(16, 16); if (!c) return (honest = false);
  const sent = new ImageData(16, 16); for (let i = 0; i < sent.data.length; i++) sent.data[i] = i % 4 === 3 ? 255 : (i * 7) & 255;
  c.putImageData(sent, 0, 0);
  const got = c.getImageData(0, 0, 16, 16).data;
  return (honest = sent.data.every((v, i) => v === got[i]));
}

export const openJpeg: ReadJpeg = async (bytes, width, height, take) => {
  if (width > MAX_SIDE || height > MAX_SIDE || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' || !readsTrue()) return false;
  let bitmap: ImageBitmap;
  // the samples as they are in the file: the PDF says what colours they are
  try { bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { return false; }
  try {
    if (bitmap.width !== width || bitmap.height !== height) return false;
    const c = canvasOf(width, Math.min(ROWS, height)); if (!c) return false;
    for (let y = 0; y < height; y += ROWS) { const rows = Math.min(ROWS, height - y); c.drawImage(bitmap, 0, -y); take(c.getImageData(0, 0, width, rows).data, rows, 4); }
    return true;
  } finally { bitmap.close(); }
};
