// STORY-013 AC-3 (security review of PR #120, Low): an OCR text layer under a scanned page image is not born-digital text. It is never auto-accepted, whatever its score. Synthetic pages only.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { shippedThresholds } from '../src/extraction/route.ts';
import { hasPagePicture, pageSource, scannerMetadata } from '../src/extraction/text-source.ts';
import { cells, pageOf } from './helpers/page.ts';

// the switch on: the shipped file has it off until the owner has answered (23 Dec 2026)
const on = { ...shippedThresholds, autoAcceptOn: true };
const row = cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H');
const { images: _reported, ...unreported } = pageOf([row]); // 595 x 842, a page that does not report its images
const page = { ...unreported, images: [] }; // the same page, reporting that it has none
const full = { x: 0, y: 0, w: 595, h: 842 };
const withImages = (images: { x: number; y: number; w: number; h: number }[]) => ({ ...page, images });

describe('STORY-013 AC-3 fail closed: a page that does not report its images is never digital', () => {
  it('STORY-013 AC-3 no `images` on the page: a digital claim reads as embedded-ocr and the row is pending', () => {
    expect(pageSource('digital', unreported)).toBe('embedded-ocr');
    expect(pageSource('digital', { ...unreported, images: undefined })).toBe('embedded-ocr');
    expect(pageSource('digital', { ...unreported, images: null as never })).toBe('embedded-ocr');
    expect(extractValues([unreported], { source: 'digital', thresholds: on })[0]).toMatchObject({ source: 'embedded-ocr', verification_status: 'pending', chart_eligible: false });
  });
  it('STORY-013 AC-3 one unreporting page among reporting ones holds only itself', () => {
    const out = extractValues([{ ...page, page: 1 }, { ...unreported, page: 2 }], { source: 'digital', thresholds: on });
    expect(out.map((v) => [v.page, v.verification_status])).toEqual([[1, 'auto_accepted'], [2, 'pending']]);
  });
});

describe('STORY-013 AC-3 an embedded OCR layer is told apart from born-digital text', () => {
  it('STORY-013 AC-3 a page with one image over the whole page is a page picture, so a digital claim becomes embedded-ocr', () => {
    expect(hasPagePicture(withImages([full]))).toBe(true);
    expect(hasPagePicture(withImages([{ x: 10, y: 10, w: 575, h: 822 }]))).toBe(true); // a scan with margins
    expect(pageSource('digital', withImages([full]))).toBe('embedded-ocr');
  });
  it('STORY-013 AC-3 a logo, a chart or a stamp is not a page picture; a page that reports an empty list of images is born-digital', () => {
    expect(hasPagePicture(withImages([{ x: 20, y: 20, w: 120, h: 60 }]))).toBe(false);
    expect(hasPagePicture(withImages([{ x: 0, y: 0, w: 595, h: 300 }]))).toBe(false); // the top third only
    expect(hasPagePicture(withImages([]))).toBe(false);
    expect(pageSource('digital', withImages([]))).toBe('digital');
    expect(pageSource('digital', withImages([{ x: 20, y: 20, w: 120, h: 60 }]))).toBe('digital');
  });
  it('STORY-013 AC-3 two small images do not add up to a page picture, and an image off the page counts only where it overlaps', () => {
    expect(hasPagePicture(withImages([{ x: 0, y: 0, w: 595, h: 300 }, { x: 0, y: 400, w: 595, h: 300 }]))).toBe(false);
    expect(hasPagePicture(withImages([{ x: -2000, y: -2000, w: 2100, h: 2100 }]))).toBe(false);
  });
  it('STORY-013 AC-3 scanner or OCR tools in the Producer or Creator make every page embedded-ocr; ordinary producers do not', () => {
    for (const producer of ['Tesseract 5.3', 'ABBYY FineReader PDF', 'CamScanner', 'Adobe Scan', 'Microsoft Office Lens', 'OCRmyPDF 16']) expect(scannerMetadata({ producer }), producer).toBe(true);
    expect(scannerMetadata({ creator: 'Genius Scan' })).toBe(true);
    for (const producer of ['Skia/PDF m120', 'iText 7', 'wkhtmltopdf', 'Microsoft Word', 'LibreOffice 7']) expect(scannerMetadata({ producer }), producer).toBe(false);
    expect(scannerMetadata(undefined)).toBe(false);
    expect(pageSource('digital', page, { producer: 'CamScanner' })).toBe('embedded-ocr');
  });
  it('STORY-013 AC-3 a stricter claim is never relaxed', () => {
    expect(pageSource('ocr', page)).toBe('ocr');
    expect(pageSource('embedded-ocr', page)).toBe('embedded-ocr');
  });
  it('STORY-013 AC-3 read through extractValues: the same perfect row is auto-accepted on a born-digital page and pending on a scanned one or with a scanner producer', () => {
    expect(extractValues([page], { source: 'digital', thresholds: on })[0]).toMatchObject({ source: 'digital', verification_status: 'auto_accepted' });
    expect(extractValues([withImages([full])], { source: 'digital', thresholds: on })[0]).toMatchObject({ source: 'embedded-ocr', verification_status: 'pending', chart_eligible: false });
    expect(extractValues([page], { source: 'digital', metadata: { producer: 'Tesseract 5.3' }, thresholds: on })[0]).toMatchObject({ source: 'embedded-ocr', verification_status: 'pending', chart_eligible: false });
  });
  it('STORY-013 AC-3 per page: in a document with one scanned page, only that page is held', () => {
    const out = extractValues([{ ...page, page: 1 }, { ...withImages([full]), page: 2 }], { source: 'digital', thresholds: on });
    expect(out.map((v) => [v.page, v.verification_status])).toEqual([[1, 'auto_accepted'], [2, 'pending']]);
  });
});
