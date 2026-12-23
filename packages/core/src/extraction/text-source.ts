// Born-digital text or an OCR layer a scanner wrote under a page image? (security review of PR #120, Low.) An OCR layer is invisible text over a picture of the page: it was READ by a program, so it is
// never auto-accepted. Two signals, either one is enough: one image covers nearly the whole page, or the document's Producer or Creator names a scanner or OCR tool. Pure; the platform PDF
// adapter reports `images` (position and size of each painted image, points, origin top-left; an empty array when there are none) and the Producer and Creator strings. A page that does not report `images` is `embedded-ocr` (fail closed). No health data is read or kept.
import type { PositionedText } from './parse.ts';
import type { Source } from './route.ts';

export interface DocumentMetadata { producer?: string | null; creator?: string | null }

/** A single image covering at least this share of the page counts as a page picture. Not an accuracy threshold (those live in thresholds.json); 0.8 errs towards `embedded-ocr`, the stricter source:
 * a figure or logo never covers four fifths of a page, a full-page scan always does (margins aside). */
const PAGE_PICTURE_SHARE = 0.8;
const SCANNER_NAMES = /ocr|scan|tesseract|abbyy|finereader|camscanner|genius|office\s*lens|naps2|paperport|readiris|omnipage|vuescan|ricoh|xerox|canon\s*(?:ij|imag)|hp\s*(?:scan|smart)|epson/i;

/** True when one image of the page covers nearly all of it. A page whose size is unreadable counts as a picture (fail closed); `images` is checked by the caller. */
export function hasPagePicture(page: PositionedText): boolean {
  const area = page.width * page.height;
  if (!(area > 0)) return true;
  if (!Array.isArray(page.images)) return false;
  return page.images.some((i) => {
    const w = Math.min(i.x + i.w, page.width) - Math.max(i.x, 0);
    const h = Math.min(i.y + i.h, page.height) - Math.max(i.y, 0);
    return w > 0 && h > 0 && (w * h) / area >= PAGE_PICTURE_SHARE;
  });
}

export function scannerMetadata(m: DocumentMetadata | undefined): boolean {
  return [m?.producer, m?.creator].some((s) => typeof s === 'string' && SCANNER_NAMES.test(s));
}

/** The source of a page's text: the caller's claim, made stricter when the page or the document looks scanned. A claim of `ocr` or `embedded-ocr` is never relaxed.
 * Fail closed: a `digital` claim stays digital only when the page REPORTS its images (an array, possibly empty). A page that does not say, because its adapter does not look yet, is `embedded-ocr`. */
export function pageSource(claimed: Source, page: PositionedText, meta?: DocumentMetadata): Source {
  if (claimed !== 'digital') return claimed;
  if (!page || !Array.isArray(page.images)) return 'embedded-ocr';
  return hasPagePicture(page) || scannerMetadata(meta) ? 'embedded-ocr' : 'digital';
}
