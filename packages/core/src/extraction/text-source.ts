// Born-digital text or an OCR layer a scanner wrote under or over a page picture? (security review of PR #120, Low; S5-A12.) An OCR layer was READ by a program, so it is never auto-accepted. Any one signal is enough:
//   - the images of the page TOGETHER (their union, so strips and tiles count and an overlap counts once) cover most of it;
//   - the page holds text in an invisible render mode, however little of it the images cover;
//   - a row that was read lies on an image (checked by the parser with `onPicture`);
//   - the document's Producer or Creator names a scanner or OCR tool.
// Not covered: a scan turned into vector outlines, or painted with a shading, under visible text. Pure; the adapters report `images` (points, origin top-left; an empty array when there are none), `invisibleText` and the
// Producer and Creator strings (pdf/graphics.ts). A page that does not report `images` is `embedded-ocr` (fail closed). No health data is read or kept.
import type { PageImage, PositionedText } from './parse.ts';
import type { Source } from './route.ts';

export interface DocumentMetadata { producer?: string | null; creator?: string | null; /** The reader could not establish how the document was made. */ unread?: boolean }

/** Images covering at least this share of the page together count as a page picture. Not an accuracy threshold (those live in thresholds.json); 0.8 errs towards `embedded-ocr`, the stricter source:
 * a figure or logo never covers four fifths of a page, a full-page scan always does (margins aside). */
const PAGE_PICTURE_SHARE = 0.8;
/** A row (or its value) covered at least this much by images is read as lying on a picture: more than the edge of a logo brushing it. */
const ROW_ON_PICTURE_SHARE = 0.5;
/** More images than this on one page are not judged (the union costs the square of their number): read as a picture. */
const MAX_JUDGED_IMAGES = 200;
const SCANNER_NAMES = /ocr|scan|tesseract|abbyy|finereader|camscanner|genius|office\s*lens|naps2|paperport|readiris|omnipage|vuescan|paper\s*capture|konica|minolta|ricoh|xerox|canon\s*(?:ij|imag)|hp\s*(?:scan|smart)|epson/i;

interface Rect { x: number; y: number; w: number; h: number }
/** The share (0 to 1) of `frame` under the union of `images`; 1 when it cannot be worked out (too many images, a box or a frame that is not numbers). */
function coveredShare(frame: Rect, images: readonly Rect[]): number {
  if (!(frame.w > 0 && frame.h > 0) || images.length > MAX_JUDGED_IMAGES || images.some((i) => ![i.x, i.y, i.w, i.h].every(Number.isFinite))) return 1;
  const clipped = images.map((i) => ({ x0: Math.max(i.x, frame.x), x1: Math.min(i.x + i.w, frame.x + frame.w), y0: Math.max(i.y, frame.y), y1: Math.min(i.y + i.h, frame.y + frame.h) })).filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
  const xs = [...new Set(clipped.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
  const byTop = clipped.sort((a, b) => a.y0 - b.y0);
  let area = 0;
  for (let k = 0; k + 1 < xs.length; k++) {
    let to = -Infinity; let height = 0;
    for (const r of byTop) {
      if (r.x0 > xs[k]! || r.x1 < xs[k + 1]! || r.y1 <= to) continue;
      height += r.y1 - Math.max(r.y0, to); to = r.y1;
    }
    area += (xs[k + 1]! - xs[k]!) * height;
  }
  return area / (frame.w * frame.h);
}

/** True when the images of the page cover most of it together. A page whose size is unreadable counts as a picture (fail closed); that `images` is there is checked by the caller. */
export function hasPagePicture(page: PositionedText): boolean {
  if (!(page.width > 0 && page.height > 0)) return true;
  return Array.isArray(page.images) && coveredShare({ x: 0, y: 0, w: page.width, h: page.height }, page.images) >= PAGE_PICTURE_SHARE - 1e-9;
}

/** Rows times images of one page may not pass this: every row is laid over every picture, on the phone's JS thread. Over it the page is taken for a picture. */
const MAX_ROW_IMAGE_WORK = 100_000;
export const tooMuchToLayOver = (page: PositionedText, rows: number): boolean => Array.isArray(page.images) && (page.images.length > MAX_JUDGED_IMAGES || page.images.length * rows > MAX_ROW_IMAGE_WORK);

/** True when a box of the page (x, y, width, height as shares of the page, the parser's `bbox`) lies on the images. */
export function onPicture(page: PositionedText, box: readonly [number, number, number, number]): boolean {
  if (!Array.isArray(page.images) || page.images.length === 0) return false;
  const [x, y, w, h] = box;
  return coveredShare({ x: x * page.width, y: y * page.height, w: w * page.width, h: h * page.height }, page.images) >= ROW_ON_PICTURE_SHARE;
}

/** The one reading of what `pageImages` says about a page, for page removal: it paints a picture, it does not, or (null) that cannot be told. Unknown is never auto-accepted and never removed. */
export const paintsPicture = (page: { images: readonly unknown[] } | null | undefined): boolean | null => (page ? page.images.length > 0 : null);

export function scannerMetadata(m: DocumentMetadata | undefined): boolean {
  return m?.unread === true || [m?.producer, m?.creator].some((s) => typeof s === 'string' && SCANNER_NAMES.test(s));
}

/** A letterhead is taken for one only when it is on at least this many pages, and as many of them have a text of their own. */
const LETTERHEAD_PAGES = 3;
/**
 * STORY-124: the pages without their letterhead, for the questions of this file only. A laboratory's stationery is often ONE picture as large as the page, under the text of every page; so is what an
 * online PDF compressor makes of it. A scan is a picture of one page: its rows are in it, so it cannot be the same picture, byte for byte and at the same place, on three pages that say different things.
 * What is left out is only such a picture, painted before any text of its page (pdf/graphics.ts). Invisible text, a scanner's name and every other picture count as before.
 */
export function withoutLetterhead(pages: readonly PositionedText[]): PositionedText[] {
  const said = new Map<string, Set<string>>();
  for (const p of pages) for (const i of Array.isArray(p?.images) ? p.images : []) if (i.samePicture !== undefined && (i.onPages ?? 0) >= LETTERHEAD_PAGES && Array.isArray(p.items)) (said.get(i.samePicture) ?? said.set(i.samePicture, new Set()).get(i.samePicture)!).add(p.items.map((t) => t.text).join(' '));
  const isLetterhead = (i: PageImage): boolean => i.samePicture !== undefined && (said.get(i.samePicture)?.size ?? 0) >= LETTERHEAD_PAGES;
  return pages.map((p) => (Array.isArray(p?.images) && p.images.some(isLetterhead) ? { ...p, images: p.images.filter((i) => !isLetterhead(i)) } : p));
}

/** The source of a page's text: the caller's claim, made stricter when the page or the document looks scanned. A claim of `ocr` or `embedded-ocr` is never relaxed.
 * Fail closed: a `digital` claim stays digital only when the page REPORTS its images (an array, possibly empty). A page that does not say, because its adapter does not look yet, is `embedded-ocr`. */
export function pageSource(claimed: Source, page: PositionedText, meta?: DocumentMetadata): Source {
  if (claimed !== 'digital') return claimed;
  if (!page || !Array.isArray(page.images)) return 'embedded-ocr';
  return page.invisibleText === true || hasPagePicture(page) || scannerMetadata(meta) ? 'embedded-ocr' : 'digital';
}
