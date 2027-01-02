// STORY-114 (2 January 2027): on the sheet of one value nothing moves when the picture of its row comes, is partly hidden, or can't be shown: "Correct this value" was pushed down by 28 px just then, and a press that
// was under way opened nothing (Firefox and WebKit). Made-up people and values.
import { deflateSync, crc32 } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { correctButton } from './support/new-look.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, seedReviewWorld } from './support/review.ts';

/** A grey PNG that stands for a page of a report. */
function pagePng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), data.length + 8); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8;
  const rows = Buffer.alloc((width + 1) * height, 200);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const middle = async (page: Page, id: string) => { const b = (await T(page, id).boundingBox())!; return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; };

for (const look of ['standard', 'calm'] as const) for (const width of [390, 1280]) for (const ends of ['comes', 'cannot be shown'] as const) {
  test(`STORY-114 ${look} at ${width}: a press on "Correct this value" counts while the picture of the row ${ends} (web)`, async ({ page, baseURL }) => {
    requireEnv();
    const w = await seedReviewWorld(db(), { calm: look === 'calm' });
    await page.setViewportSize({ width, height: 800 });
    let release = () => {};
    const held = new Promise<void>((done) => { release = done; });
    await page.route('**/functions/v1/sign-download', async (route) => { await held; await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${baseURL}/stub-page.png` }) }); });
    await page.route('**/stub-page.png', (route) => route.fulfill(ends === 'comes' ? { status: 200, contentType: 'image/png', body: pagePng(600, 850) } : { status: 500, body: '' }));
    await signInAs(page, 'owner');
    await page.goto(`/reports/${docOf(w, 'A')}`);
    await (await correctButton(page, idOf(w, 'CHOL'))).click();
    await expect(T(page, 'review-crop-loading')).toBeVisible();
    await T(page, 'value-correct').scrollIntoViewIfNeeded();
    const at = await middle(page, 'value-correct');
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    release();
    if (ends === 'comes') await expect(T(page, 'value-crop').locator('img')).toBeVisible(); else await expect(T(page, 'review-crop-failed')).toBeVisible();
    await page.waitForTimeout(400); // the picture opens at its reading size a moment after it is drawn, and then the line under it is known
    expect(Math.abs((await middle(page, 'value-correct')).y - at.y), 'the button stands where it was').toBeLessThanOrEqual(2);
    await page.mouse.up();
    await expect(T(page, 'correct-title')).toBeFocused();
  });
}

test('STORY-114 Calm on a phone: the whole button is in view on opening and stays there; "Part of the row is hidden" comes under it, and the picture is described by it (web)', async ({ page, baseURL }) => {
  requireEnv();
  const w = await seedReviewWorld(db(), { calm: true });
  await db().exec(`update public.lab_values set bbox = '{0.05,0.4,0.9,0.006}' where id = '${idOf(w, 'CHOL')}'`); // wide and thin: the picture opens enlarged, and a part of the row is outside
  await page.setViewportSize({ width: 390, height: 844 });
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route('**/functions/v1/sign-download', async (route) => { await held; await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${baseURL}/stub-page.png` }) }); });
  await page.route('**/stub-page.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: pagePng(600, 850) }));
  await signInAs(page, 'owner');
  await page.goto(`/reports/${docOf(w, 'A')}`);
  await (await correctButton(page, idOf(w, 'CHOL'))).click();
  await expect(T(page, 'review-crop-loading')).toBeVisible();
  await expect(T(page, 'value-correct')).toBeInViewport({ ratio: 1 });
  const before = (await T(page, 'value-correct').boundingBox())!;
  release();
  const line = T(page, 'review-crop-hidden');
  await expect(line).toBeVisible();
  await expect(T(page, 'value-correct')).toBeInViewport({ ratio: 1 });
  const after = (await T(page, 'value-correct').boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2);
  expect((await line.boundingBox())!.y).toBeGreaterThanOrEqual(after.y + after.height);
  await expect(T(page, 'value-crop').getByRole('region')).toHaveAccessibleDescription(await line.innerText());
});
