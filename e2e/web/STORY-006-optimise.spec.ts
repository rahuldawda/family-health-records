// STORY-006 AC5, AC6, AC9, AC10, STORY-007 AC7 (the note), STORY-096 AC3 (the browser's side) and security S5-A6 R3 to R8 on the web: what the person sees (sizes before and after), and what the page really sends, in order, with
// the real engines against the real functions. UNRUN until the screens exist (needs local Supabase, MinIO and the stand-in; docs/testing/s5/S5-A6.md has the ids, the env and the order).
// Env: E2E_MAX_UPLOAD_BYTES = the cap the E2E build and the functions server are started with (the production cap is provisional, TL-7: nothing here pins it).
// Synthetic fixtures only (fixtures/reports, fixtures/hostile). Only counts, codes and fixture names are put in a message.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs, type Family } from './support/family.ts';
import { browserStorage, startUpload, tempFile, watchUpload } from './support/upload.ts';

const HOSTILE = '../../fixtures/hostile/hostile-pdfs.mjs'; // a variable path: the generator has no type declarations
const { CANARY_REMOVED_PAGE, hostileE1 } = (await import(HOSTILE)) as { CANARY_REMOVED_PAGE: string; hostileE1: () => Uint8Array };
const FX = (name: string) => resolve(import.meta.dirname, '../../fixtures/reports', name);
const sha = (b: Uint8Array | Buffer) => createHash('sha256').update(b).digest('hex');
const HEX64 = /[0-9a-f]{64}/i;
const ACTIVE = /\/JavaScript|\/JS\b|\/EmbeddedFile|\/Launch|\/OpenAction/;
/** hostileE1 with page 2 made provably blank: the canary stays in its content as a comment. Same length, so the offsets of the file hold. */
function blankPageE1(): Buffer {
  const s = Buffer.from(hostileE1()).toString('latin1'); const words = `BT /F1 12 Tf 72 700 Td (${CANARY_REMOVED_PAGE}) Tj ET`;
  expect(s.split(words), 'the page to drop is found once').toHaveLength(2);
  return Buffer.from(s.replace(words, `%${CANARY_REMOVED_PAGE}`.padEnd(words.length)), 'latin1');
}
let fam: Family;
test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), []); });

test.describe('STORY-006 AC5 the sizes before and after', () => {
  test('STORY-006 AC5 a scanned fixture shows either "Made smaller: <size> to <size>." with the second number smaller, or no sizes line when it stays about the same; never "Not optimised" (nothing failed), never an error', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner'); expect(await startUpload(page, FX('fx21-scanned-pdf-no-text-layer/report.pdf'), fam.owner.profileId)).toBe('review');
    const smaller = page.getByTestId('upload-made-smaller'); await expect(page.getByTestId('upload-kept-pages')).toBeVisible(); // the two lines are drawn together
    await expect(page.getByTestId('upload-not-optimised')).toHaveCount(0);
    if (await smaller.isVisible()) {
      const m = /: ([\d.,]+) (MB|KB) to ([\d.,]+) (MB|KB)\./.exec((await smaller.innerText()).trim()); expect(m, 'the sizes line has two numbers with units').not.toBeNull();
      const bytes = (n: string, u: string) => Number(n.replace(/,/g, '')) * (u === 'MB' ? 1_000_000 : 1000); expect(bytes(m![3]!, m![4]!)).toBeLessThan(bytes(m![1]!, m![2]!));
    } else { await expect(page.getByTestId('upload-same-size')).toHaveCount(0); await expect(page.getByText(/File size|stays about the same/)).toHaveCount(0); }
    await expect(page.getByTestId('upload-refused')).toHaveCount(0);
    const said = await smaller.isVisible(); await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    const picked = readFileSync(FX('fx21-scanned-pdf-no-text-layer/report.pdf')).length; const stored = w.sent.find((s) => s.kind === 'put')!.body!.length;
    expect(said, 'the line is there exactly when the stored file is more than a tenth smaller').toBe((picked - stored) * 10 > picked);
  });
  test('STORY-007 AC7 a fixture with two blank pages: "3 pages kept, 2 blank pages removed." is on the check screen, and the removed pages are said again after saving', async ({ page }) => {
    await signInAs(page, 'owner'); expect(await startUpload(page, FX('../page-removal/pr01-two-blank-pages-digital/report.pdf'), fam.owner.profileId)).toBe('review');
    await expect(page.getByTestId('upload-kept-pages')).toHaveText('3 pages kept, 2 blank pages removed.');
    await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await expect(page.getByTestId('upload-removed-pages')).toHaveText('2 pages removed (blank pages).');
    const row = (await db().rows(`select removed_page_count, page_count from public.documents where profile_id = '${fam.owner.profileId}'`))[0]!; expect(Number(row[0])).toBe(2); expect(Number(row[1])).toBe(3);
  });
});

test.describe('STORY-006 AC6 and AC9 one stored copy, cleaned first, and the wire shows it', () => {
  test('STORY-006 AC9 a PDF with script and a page to drop: ONE PUT, whose bytes have no active content and are exactly what the row records; the picked file\'s hash is the source hash', async ({ page }) => {
    const w = await watchUpload(page); const picked = blankPageE1(); const file = tempFile('hostile-e1.pdf', picked);
    await signInAs(page, 'owner'); expect(await startUpload(page, file, fam.owner.profileId)).toBe('review'); await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    const puts = w.sent.filter((s) => s.kind === 'put'); expect(puts, 'one object is stored').toHaveLength(1); const body = puts[0]!.body!;
    expect(body.subarray(0, 5).toString('latin1')).toBe('%PDF-'); expect(body.toString('latin1')).not.toMatch(ACTIVE); expect(body.toString('latin1')).not.toContain(CANARY_REMOVED_PAGE);
    const row = (await db().rows(`select sha256, source_sha256, size_bytes::text, status from public.documents where profile_id = '${fam.owner.profileId}'`))[0]!;
    expect(row).toEqual([sha(body), sha(picked), String(body.length), 'ready']);
    expect((await db().rows(`select page_count, removed_page_count from public.documents where profile_id = '${fam.owner.profileId}'`))[0], 'the blank page really went').toEqual(['2', '1']);
  });
  test('STORY-006 AC10 a small file the engines handle without failing: no label, no "Not optimised" line or chip, no error', async ({ page }) => {
    await watchUpload(page); await signInAs(page, 'owner'); const small = tempFile('tiny.pdf', Buffer.from(readFileSync(FX('fx01-lipid-single-column-digital/report.pdf'))));
    expect(await startUpload(page, small, fam.owner.profileId)).toBe('review');
    await expect(page.getByTestId('upload-kept-pages')).toBeVisible(); await expect(page.getByTestId('upload-not-optimised')).toHaveCount(0); await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    const labels = (await db().rows(`select labels::text from public.documents where profile_id = '${fam.owner.profileId}'`))[0]![0];
    expect(labels).toBe('{}'); await expect(page.getByTestId('upload-chip-not-optimised')).toHaveCount(0); await expect(page.getByTestId('upload-refused')).toHaveCount(0);
  });
});

test.describe('STORY-006 R4 R5 R6 R7 the order, the page text, the URLs and the browser', () => {
  test('STORY-006 R4 the requests go create-upload, pages, values, PUT, complete-upload in that order; no value is sent as auto_accepted; no request URL holds a hash; R5 the text of a removed page is nowhere', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner'); expect(await startUpload(page, tempFile('hostile-e1.pdf', blankPageE1()), fam.owner.profileId)).toBe('review');
    await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    const order = w.kinds().filter((k, i, a) => a[i - 1] !== k); expect(order).toEqual(['create-upload', 'pages', 'values', 'put', 'complete-upload']);
    const storedBody = w.sent.find((s) => s.kind === 'put')!.body!; const fileHashes = [sha(blankPageE1()), sha(storedBody)];
    for (const s of w.sent) {
      const u = new URL(s.url); for (const k of [...u.searchParams.keys()]) if (/^x-amz-(signature|credential)$/i.test(k)) u.searchParams.delete(k); // a SigV4 signature is 64 hex characters and is not a file hash
      expect(HEX64.test(u.href), `${s.kind} URL has no hash`).toBe(false); for (const h of fileHashes) expect(decodeURIComponent(s.url).toLowerCase(), `${s.kind} URL holds no hash of the file`).not.toContain(h);
      const text = (s.body ?? Buffer.alloc(0)).toString('latin1'); expect(text).not.toContain('auto_accepted'); if (s.kind !== 'put') expect(text).not.toContain(CANARY_REMOVED_PAGE); }
    const created = JSON.parse(w.sent.find((s) => s.kind === 'create-upload')!.body!.toString('utf8')) as Record<string, unknown>; expect(typeof created.sha256).toBe('string'); expect(created).not.toHaveProperty('name'); expect(created).not.toHaveProperty('file_name');
    const pages = await db().rows(`select page_no, text_source, text from public.document_pages order by page_no`); expect(pages.map((p) => p[0])).toEqual(pages.map((_, i) => String(i + 1))); for (const p of pages) { expect(p[1]).toBe('text_layer'); expect(p[2]).not.toContain(CANARY_REMOVED_PAGE); }
  });
  test('STORY-006 R7 blob URLs: after a completed, a cancelled and a refused upload, as many are revoked as were made; and the browser keeps no file text, bytes or page text', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner');
    expect(await startUpload(page, FX('fx22-digital-pdf-text-layer/report.pdf'), fam.owner.profileId)).toBe('review'); await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await page.getByTestId('upload-done').click();
    expect(await startUpload(page, FX('fx22-digital-pdf-text-layer/report.pdf'), fam.owner.profileId)).toBe('review'); await page.getByTestId('upload-cancel').click(); await expect(page.getByTestId('add-report')).toBeEnabled();
    expect(await startUpload(page, tempFile('not-a-report.pdf', Buffer.from('this is not a pdf, it is a note\n')), fam.owner.profileId)).toBe('refused'); await page.getByTestId('upload-cancel').click();
    const b = await w.blobs(); expect(new Set(b.revoked).size, 'every blob URL made is revoked').toBe(new Set(b.made).size); for (const u of b.made) expect(b.revoked).toContain(u);
    const kept = await browserStorage(page); const pdf = readFileSync(FX('fx22-digital-pdf-text-layer/report.pdf')).toString('latin1').slice(0, 20); expect(kept).not.toContain(pdf.slice(0, 8)); for (const s of ['Hemoglobin', 'Cholesterol', 'Synthetic Patient']) expect(kept, s).not.toContain(s);
  });
  test('STORY-001 R8.2 a JPEG with a camera block and a GPS tag is stored without it: the PUT body holds no Exif and no GPS marker, and is a JPEG still', async ({ page }) => {
    const w = await watchUpload(page); const jpg = readFileSync(FX('fx20-phone-photo-jpeg/report.jpg')); const app1 = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from('GPSLatitude GPS-CANARY-LAT GPSLongitude GPS-CANARY-LON')]);
    const marked = Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255]), app1, jpg.subarray(2)]);
    await signInAs(page, 'owner'); expect(await startUpload(page, tempFile('photo.jpg', marked), fam.owner.profileId, 'photos')).toBe('review'); await expect(page.getByTestId('upload-no-ocr')).toBeVisible();
    await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    const body = w.sent.filter((s) => s.kind === 'put')[0]!.body!; expect([body[0], body[1]]).toEqual([0xff, 0xd8]); const text = body.toString('latin1'); expect(text).not.toMatch(/GPS-CANARY|GPSLatitude|Exif/);
  });
});

test.describe('STORY-006 R3 the cap', () => {
  test('STORY-006 R3 a file one byte over the cap is refused on choosing, with the number-free copy, before any request or any reading', async ({ page }) => {
    const cap = Number(process.env.E2E_MAX_UPLOAD_BYTES); if (!Number.isSafeInteger(cap) || cap < 1) throw new Error('E2E_MAX_UPLOAD_BYTES must be set');
    const w = await watchUpload(page); await signInAs(page, 'owner'); const big = tempFile('big.pdf', Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(cap + 1 - 9)]));
    await page.getByTestId('add-report').click(); await page.getByTestId('upload-choose-file').click(); await page.getByTestId('upload-file-input').setInputFiles(big);
    await expect(page.getByTestId('upload-too-large')).toBeVisible(); await expect(page.getByTestId('upload-refused')).toBeFocused(); await expect(page.getByTestId('upload-refused-body')).not.toContainText(/\d+ MB/); /* the cap is provisional: the copy has no number (team lead, Q2) */ await expect(page.getByTestId('upload-progress')).toHaveCount(0); expect(w.sent).toEqual([]);
  });
});
