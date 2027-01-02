// STORY-014 AC-1: every review screen opens at its top, so the picture of the paper is seen before anyone says it matches (design review, 23 Dec 2026).
// Developer spec: 360x640 and 360x800, both looks, text at 100% and 200%. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, checkReady, listReady, openList, queueOrder, seedReviewWorld, start } from './support/review.ts';
import { pageAnswered } from './support/viewport.ts';

const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }).then(() => pageAnswered(page));
/** How much of the element's height is inside the window, 0 to 100. */
const shown = (page: Page, id: string): Promise<number> => T(page, id).evaluate((e) => {
  const r = e.getBoundingClientRect();
  return r.height ? Math.round((100 * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) / r.height) : 0;
});
async function atTop(page: Page, titleId: string, where: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => scrollY), { message: `scrollY ${where}` }).toBe(0);
  expect(await shown(page, titleId), `title in the window ${where}`).toBe(100);
}
async function pictureAtTop(page: Page, percent: number, where: string): Promise<void> {
  await checkReady(page);
  await atTop(page, 'review-check-title', where);
  const picture = await shown(page, 'review-crop');
  const yes = await shown(page, 'review-yes');
  console.log(`[top] ${where}: scrollY ${await page.evaluate(() => scrollY)}, picture ${picture}% in the window, "Yes" ${yes}%`);
  if (percent === 100) expect(picture, `some of the picture ${where}`).toBeGreaterThan(0);
}

for (const calm of [false, true]) {
  for (const height of [640, 800]) {
    for (const percent of [100, 200]) {
      const name = `${calm ? 'Calm' : 'Standard'} 360x${height} ${percent}%`;
      test(`STORY-014 AC-1 ${name}: Start, each answer, Undo and Back open the screen at its top`, async ({ page }) => {
        requireEnv();
        await seedReviewWorld(db(), { calm });
        await page.setViewportSize({ width: 360, height });
        await signInAs(page, 'owner');
        await openList(page);
        if (percent === 200) await bigText(page);
        // the click scrolls down to the button first, as a thumb would
        await start(page);
        await pictureAtTop(page, percent, `${name} after Start`);
        for (const n of [1, 2]) {
          await T(page, 'review-yes').click();
          await expect(T(page, 'review-snackbar')).toBeVisible();
          await pictureAtTop(page, percent, `${name} after answer ${n}`);
        }
        await T(page, 'review-undo').click();
        await pictureAtTop(page, percent, `${name} after Undo`);
        // Back from a value scrolled to its end: the list opens at its top
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await T(page, 'review-check-back').click(); await listReady(page);
        await expect(T(page, 'review-list')).toBeVisible();
        await atTop(page, 'review-title', `${name} after Back`);
        await start(page);
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.goBack(); await listReady(page);
        await expect(T(page, 'review-list')).toBeVisible();
        await atTop(page, 'review-title', `${name} after the browser's Back`);
      });
    }
  }
}

for (const calm of [false, true]) {
  test(`STORY-014 AC-1 STORY-013 AC-8 ${calm ? 'Calm' : 'Standard'} 200%: "Check them" on Home opens the list at its top`, async ({ page }) => {
    requireEnv();
    await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width: 360, height: 640 });
    await signInAs(page, 'owner');
    await expect(T(page, 'review-card-check')).toBeVisible();
    await bigText(page);
    await T(page, 'review-card-check').click();
    await expect(T(page, 'review-list')).toBeVisible();
    await atTop(page, 'review-title', 'after Check them');
  });

  test(`STORY-014 AC-2 ${calm ? 'Calm' : 'Standard'} 360 px: "Undo" in the bar stays on one line`, async ({ page }) => {
    requireEnv();
    await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width: 360, height: 640 });
    await signInAs(page, 'owner');
    await openList(page);
    for (const percent of [100, 200]) {
      if (percent === 200) await bigText(page);
      if (percent === 100) await start(page); else await T(page, 'review-yes').click();
      if (percent === 100) { await checkReady(page); await T(page, 'review-yes').click(); }
      await expect(T(page, 'review-undo')).toBeVisible();
      const lines = await T(page, 'review-undo').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
      expect(lines, `lines of "Undo" at ${percent}%`).toBe(1);
    }
  });
}

// The side-by-side page (1280 wide): the row is scrolled into view inside the picture's own box; the window stays at the top.
test('STORY-014 AC-1 Standard 1280x800: Start and each answer open the screen at its top, with the row in the window', async ({ page }) => {
  requireEnv();
  await seedReviewWorld(db());
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the scroll to the row is instant, so there is nothing to wait out
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openList(page);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await start(page);
  const values = queueOrder().length; // every value of the newest report: rows high and low on the page
  for (let i = 0; i < values; i++) {
    const when = i === 0 ? 'after Start' : `after answer ${i}`;
    if (await T(page, 'unreadable-title').count()) break;
    await checkReady(page);
    await expect(T(page, 'page-highlight')).toBeVisible();
    await T(page, 'review-crop').locator('img').evaluate((e) => (e as HTMLImageElement).decode());
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    console.log(`[top] 1280x800 ${when}: scrollY ${await page.evaluate(() => scrollY)}, row ${await shown(page, 'page-highlight')}% in the window, "Yes" ${await shown(page, 'review-yes')}%`);
    await atTop(page, 'review-check-title', `1280 ${when}`);
    expect(await shown(page, 'page-highlight'), `the row in the window ${when}`).toBe(100);
    if (i === values - 1) break;
    const before = await T(page, 'review-check-progress').textContent();
    await T(page, 'review-yes').click();
    await expect(T(page, 'review-check-progress')).not.toHaveText(before!);
  }
});
