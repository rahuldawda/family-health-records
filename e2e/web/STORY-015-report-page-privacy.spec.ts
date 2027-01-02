// STORY-015 (S5-B10, SEC-B10-10 and SEC-B10-11): what the page view leaves in the address, title, history and browser storage, and what a hostile PDF can do in it. Developer spec. Synthetic people only.
import { seeButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, seedReviewWorld } from './support/review.ts';

/** A one-page PDF with a script on open, a link over the whole page and a file attachment. */
function hostilePdf(): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Annots [4 0 R 5 0 R] >>',
    '<< /Type /Annot /Subtype /Link /Rect [0 0 612 792] /A << /S /URI /URI (https://hostile.example/) >> >>',
    '<< /Type /Annot /Subtype /FileAttachment /Rect [10 10 40 40] /FS << /Type /Filespec /F (a.txt) >> >>',
  ];
  let out = '%PDF-1.7\n';
  const at: number[] = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const violations = (page: Page) => page.addInitScript(() => { (window as unknown as { v: string[] }).v = []; document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { v: string[] }).v.push(e.violatedDirective)); });
const seenViolations = (page: Page) => page.evaluate(() => (window as unknown as { v: string[] }).v);
/** Every place a browser keeps things, as one string. */
const kept = (page: Page) => page.evaluate(async () => [JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie, JSON.stringify(history.state), JSON.stringify(await indexedDB.databases()), JSON.stringify(await caches.keys())].join(' '));

/** The app gives one picture up to 25 s (DRAW_MS in review/pictures.ts), and the first WebKit test of a shard starts cold: 30 s for the whole test were too few (job 164022595388). */
const PICTURE = { timeout: 20_000 };
test.beforeEach(() => { test.setTimeout(60_000); });

test('STORY-015 SEC-B10-10: ids only in the address, no name in the title, and nothing of the report kept', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await violations(page);
  await signInAs(page, 'owner');
  await page.goto(`/reports/${docOf(w, 'A')}`);
  const row = idOf(w, 'GLU');
  await (await seeButton(page, row)).click();
  await expect(T(page, 'page-highlight')).toBeVisible(PICTURE);
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(`/reports/${docOf(w, 'A')}/page/2?row=${row}`);
  expect(await page.title()).toMatch(/^Page 2 of 2 - /);
  expect(await page.title()).not.toContain('Glucose');
  const stored = await kept(page);
  for (const canary of ['Glucose', 'Lab report', 'X-Amz-Signature']) expect(stored, canary).not.toContain(canary);
  for (const src of await T(page, 'report-page-region').locator('img').evaluateAll((els) => els.map((e) => e.getAttribute('src') ?? ''))) expect(src.startsWith('data:image/')).toBe(true);
  expect(await seenViolations(page)).toEqual([]);
});

test('STORY-015 SEC-B10-10: no frame for a row or page that is not there', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await violations(page);
  await signInAs(page, 'owner');
  for (const other of ['00000000-0000-4000-8000-000000000000', 'not-an-id']) {
    await page.goto(`/reports/${docOf(w, 'A')}/page/2?row=${other}`);
    await expect(T(page, 'report-page-region').locator('img')).toBeVisible(PICTURE);
    await expect(T(page, 'page-highlight')).toHaveCount(0);
    await expect(T(page, 'report-page')).not.toContainText(other);
  }
  // /page/0 is no address of the app (router.ts), so only a page past the last is tried here
  await page.goto(`/reports/${docOf(w, 'A')}/page/9`);
  await expect(T(page, 'report-page-gone')).toBeVisible();
  await expect(T(page, 'page-highlight')).toHaveCount(0);
  expect(await seenViolations(page)).toEqual([]);
});

test('STORY-015 SEC-B10-11: a PDF with a script, a link and an attachment is only a picture', async ({ page, context }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', () => errors.push('dialog'));
  await violations(page);
  // the stored file comes from a signed storage link (backend/supabase/functions/_shared/s3.ts)
  let served = 0;
  await page.route((u) => u.searchParams.has('X-Amz-Signature'), (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    served++;
    return route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: hostilePdf() });
  });
  await signInAs(page, 'owner');
  await page.goto(`/reports/${docOf(w, 'A')}/page/1`);
  await expect(T(page, 'report-page-region').locator('img')).toBeVisible(PICTURE);
  const url = page.url();
  await T(page, 'report-page-region').locator('img').click();
  await expect(T(page, 'report-page-region').locator('a')).toHaveCount(0);
  expect(context.pages()).toHaveLength(1);
  expect(page.url()).toBe(url);
  expect(served, 'the hostile file was the one drawn').toBe(1);
  expect(errors).toEqual([]);
  expect(await seenViolations(page)).toEqual([]);
});
