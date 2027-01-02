// STORY-126: the three files of the Android picture check (docs/testing/STORY-126-android-picture-check.md). scripts/ci/write-engine-fixtures.mjs puts them into the E2E build;
// apps/mobile/modules/fhr-pdf/picture-check.ts runs them. Made with heavy-pdfs.ts, the same bytes every time; every name and value is made up. Not product code.
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { draw, jpegOf, letterhead, putJpeg, scannedPage, type Pixels } from './heavy-pdfs.ts';

const A4: [number, number] = [595, 842];
/** One page a picture, each picture over the whole page. */
async function pages(pictures: [Pixels, Uint8Array][]): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false });
  for (const [p, jpeg] of pictures) { const page = d.addPage(A4); page.node.set(PDFName.of('Contents'), d.context.register(d.context.stream(draw(page, 'Im1', putJpeg(d, jpeg, p), 0, 0, ...A4)))); }
  return d.save({ useObjectStreams: false });
}
/** The same JPEG with its packed samples overwritten from the middle on. Its size, its head and its end mark stay, and no new mark comes in (no byte is 0xff), so only a decoder can tell. */
export function damageJpeg(jpeg: Uint8Array): Uint8Array {
  const out = jpeg.slice(); let a = 126; let i = out.length >> 1; while (out[i - 1] === 0xff) i++;
  for (; i < out.length - 2; i++) { a = (Math.imul(a, 1103515245) + 12345) >>> 0; out[i] = (a >>> 16) % 255; }
  return out;
}
export type PictureCheckName = 'picture-good' | 'picture-damaged' | 'picture-slow';
export async function pictureCheckPdfs(): Promise<Record<PictureCheckName, Uint8Array>> {
  const scan = scannedPage(300, 1); const head = letterhead(300); const fine = scannedPage(600, 2);
  return {
    'picture-good': await pages([[scan, await jpegOf(scan, 85)]]),
    'picture-damaged': await pages([[scan, damageJpeg(await jpegOf(scan, 75))], [head, await jpegOf(head, 85)]]),
    'picture-slow': await pages([[fine, await jpegOf(fine, 50)]]),
  };
}
