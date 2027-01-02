// STORY-014, STORY-015 (web): a report whose PDF carries its own fonts is drawn with its letters. PDF.js runs in a worker, which has no `document.fonts`: in place of
// every letter stood the same empty box, or nothing.
// No fixture carries a font, so the file is made here: nothing is on its page but text in an embedded font (Liberation Sans, which comes with PDF.js). As in most printed PDFs the text names glyphs by number,
// not letters: with letters the browser would draw another font in its place and nothing would be missing.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { expect, test, type Locator } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, openValue, seedReviewWorld } from './support/review.ts';

const webRequire = createRequire(resolve(import.meta.dirname, '../../apps/web/package.json'));
const FONT = () => readFileSync(resolve(webRequire.resolve('pdfjs-dist/package.json'), '../standard_fonts/LiberationSans-Regular.ttf'));

/** A PDF of `pages` pages with nothing but text from edge to edge: ten dots, ten times W, ten dots, and so on, so that every row of it has thin and heavy letters in turn. */
function textPdf(pages: number): Buffer {
  const font = FONT();
  const glyphs = ('.'.repeat(10) + 'W'.repeat(10)).repeat(6).split('').map((c) => (c.charCodeAt(0) - 29).toString(16).padStart(4, '0')).join(''); // this font has its letters in the order of ASCII, the space third
  const lines = Array.from({ length: 60 }, (_, i) => `1 0 0 1 0 ${830 - i * 14} Tm <${glyphs}> Tj`).join('\n');
  const stream = (dict: string, body: Buffer) => Buffer.concat([Buffer.from(`<< ${dict} /Length ${body.length} >>\nstream\n`), body, Buffer.from('\nendstream')]);
  const objects: Buffer[] = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from(`<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${8 + i} 0 R`).join(' ')}] >>`),
    Buffer.from('<< /Type /Font /Subtype /Type0 /BaseFont /ABCDEF+Made /Encoding /Identity-H /DescendantFonts [7 0 R] >>'),
    Buffer.from('<< /Type /FontDescriptor /FontName /ABCDEF+Made /Flags 4 /FontBBox [-544 -303 1302 980] /ItalicAngle 0 /Ascent 905 /Descent -212 /CapHeight 729 /StemV 80 /FontFile2 5 0 R >>'),
    stream(`/Length1 ${font.length}`, font),
    stream('', Buffer.from(`BT /F1 11 Tf\n${lines}\nET`)),
    Buffer.from('<< /Type /Font /Subtype /CIDFontType2 /BaseFont /ABCDEF+Made /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 560 /CIDToGIDMap /Identity /FontDescriptor 4 0 R >>'),
    ...Array.from({ length: pages }, () => Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 6 0 R >>')),
  ];
  const parts: Buffer[] = [Buffer.from('%PDF-1.7\n')]; const at: number[] = []; let size = parts[0]!.length;
  const add = (b: Buffer) => { parts.push(b); size += b.length; };
  objects.forEach((o, i) => { at.push(size); add(Buffer.from(`${i + 1} 0 obj\n`)); add(o); add(Buffer.from('\nendobj\n')); });
  const xref = size;
  add(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(parts);
}
/** How much heavier the heaviest of 20 upright strips of a picture is than the lightest one: about 1 when every letter is the same box, 0 when there is nothing. */
const contrast = (img: Locator) => img.evaluate(async (el: HTMLImageElement) => {
  await el.decode();
  const c = document.createElement('canvas'); c.width = el.naturalWidth; c.height = el.naturalHeight;
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(el, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; const strips = Array<number>(20).fill(0);
  for (let i = 0; i < d.length; i += 4) strips[Math.floor((((i / 4) % c.width) * 20) / c.width)]! += 765 - d[i]! - d[i + 1]! - d[i + 2]!;
  const heaviest = Math.max(...strips);
  return heaviest === 0 ? 0 : heaviest / Math.max(1, Math.min(...strips));
});

test('STORY-014 AC4 STORY-015 AC3 a report with its fonts in the file: the picture of the row and the page have their letters (web)', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  const file = textPdf(3); let served = 0;
  await page.route((u) => u.searchParams.has('X-Amz-Signature'), (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    served++;
    return route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: file });
  });
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  expect(await contrast(T(page, 'review-crop').locator('img').first()), 'the row').toBeGreaterThan(3);
  await page.goto(`/reports/${docOf(w, 'A')}/page/1`);
  const whole = T(page, 'report-page-region').locator('img');
  await expect(whole).toBeVisible({ timeout: 30_000 });
  expect(await contrast(whole), 'the page').toBeGreaterThan(3);
  expect(served, 'the file made here was the one drawn').toBeGreaterThan(0);
});
