// S5-A7 (STORY-001 AC3): the PDF of several photos: one page per picture, the picture inside as it is (a JPEG's bytes as they are; a PNG through pdf-lib's embedPng, which keeps transparency as a soft mask), so nothing
// is redrawn. A WebP is turned into a PNG first by a lossless converter port (Android's own decoder, then PNG), never a JPEG. A phone photo's EXIF "turn" tag is taken off by the clean; the turn is kept as the page's rotation.
// Never throws, no logging.
import { PDFDocument, degrees } from '@cantoo/pdf-lib';

export type BuildImage = { bytes: Uint8Array; mime: string; /** Degrees clockwise to show the picture upright (0, 90, 180, 270). */ rotate?: number };
export type BuildResult = { ok: true; bytes: Uint8Array } | { ok: false };
export interface BuildPorts { /** WebP bytes to PNG bytes, losslessly; null when it cannot. */ webpToPng(bytes: Uint8Array): Promise<Uint8Array | null> }

const PAGE_WIDTH = 595; // points: an A4 width; the height follows the picture
const NO: BuildResult = { ok: false };

/** Builds one PDF, one page per picture, in the given order. */
export async function buildPhotoPdf(images: readonly BuildImage[], ports: BuildPorts): Promise<BuildResult> {
  try {
    if (!Array.isArray(images) || images.length === 0) return NO;
    const doc = await PDFDocument.create();
    for (const im of images) {
      let embedded;
      if (im.mime === 'image/jpeg') embedded = await doc.embedJpg(im.bytes);
      else if (im.mime === 'image/png') embedded = await doc.embedPng(im.bytes);
      else if (im.mime === 'image/webp') {
        const png = await ports.webpToPng(im.bytes);
        if (!png) return NO;
        embedded = await doc.embedPng(png);
      } else return NO;
      const h = Math.max(1, Math.round((PAGE_WIDTH * embedded.height) / embedded.width));
      const page = doc.addPage([PAGE_WIDTH, h]);
      page.drawImage(embedded, { x: 0, y: 0, width: PAGE_WIDTH, height: h });
      if (im.rotate === 90 || im.rotate === 180 || im.rotate === 270) page.setRotation(degrees(im.rotate));
    }
    return { ok: true, bytes: await doc.save({ useObjectStreams: false }) };
  } catch {
    return NO;
  }
}

/** The clockwise turn that shows a picture with this EXIF orientation upright. A mirrored orientation is turned like its unmirrored one (the mirror is not undone). */
export function rotationOf(orientation: number): 0 | 90 | 180 | 270 {
  return orientation === 3 || orientation === 4 ? 180 : orientation === 6 || orientation === 5 ? 90 : orientation === 8 || orientation === 7 ? 270 : 0;
}
