// STORY-001 AC3 (S5-A7): several photos picked in one go become ONE document: each photo is cleaned of its EXIF, XMP and GPS, and only the cleaned bytes go, in the picked order, to the PDF
// builder (a port). The one PDF then goes through the upload job like any picked file. Nothing is printed, no refusal carries a value, and a port that throws is "unreadable". Never throws.
import { ACCEPTED_TYPES } from './upload-job.ts';

export interface PhotoFile { type: string; size: number; read(): Promise<Uint8Array> }
export type PhotoCode = 'empty' | 'unsupported_type' | 'too_large' | 'too_many_pages' | 'unreadable';
export interface PhotoPorts {
  limits: { maxUploadBytes: number | null; maxPages: number };
  cleanImage(bytes: Uint8Array, mime: string): Promise<{ ok: true; bytes: Uint8Array } | { ok: false }>;
  buildPdf(images: { bytes: Uint8Array; mime: string }[]): Promise<{ ok: true; bytes: Uint8Array } | { ok: false }>;
}
export type PhotoDocument =
  | { ok: true; file: { type: 'application/pdf'; size: number; read(): Promise<Uint8Array> }; pageCount: number; pickedBytes: number }
  | { ok: false; code: PhotoCode };

const IMAGE_TYPES: readonly string[] = ACCEPTED_TYPES.filter((t) => t !== 'application/pdf');
const no = (code: PhotoCode): PhotoDocument => ({ ok: false, code });

export async function assemblePhotos(photos: readonly PhotoFile[], ports: PhotoPorts): Promise<PhotoDocument> {
  if (!Array.isArray(photos) || photos.length === 0) return no('empty');
  // the types first, then the count, then the sizes: all from what the files say about themselves, before any photo is read
  if (photos.some((p) => typeof p?.type !== 'string' || !IMAGE_TYPES.includes(p.type))) return no('unsupported_type');
  const { maxUploadBytes: cap, maxPages } = ports.limits;
  if (photos.length > maxPages) return no('too_many_pages');
  let pickedBytes = 0;
  for (const p of photos) {
    if (!Number.isFinite(p.size) || p.size < 0) return no('unreadable');
    if (cap !== null && p.size > cap) return no('too_large');
    pickedBytes += p.size;
  }
  if (cap !== null && pickedBytes > cap) return no('too_large');
  try {
    const images: { bytes: Uint8Array; mime: string }[] = [];
    for (const p of photos) {
      const cleaned = await ports.cleanImage(await p.read(), p.type);
      if (!cleaned.ok) return no('unreadable');
      images.push({ bytes: cleaned.bytes, mime: p.type });
    }
    const pdf = await ports.buildPdf(images);
    if (!pdf.ok) return no('unreadable');
    const bytes = pdf.bytes;
    return { ok: true, file: { type: 'application/pdf', size: bytes.length, read: async () => bytes }, pageCount: images.length, pickedBytes };
  } catch {
    return no('unreadable');
  }
}
