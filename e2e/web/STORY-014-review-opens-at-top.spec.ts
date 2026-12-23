// STORY-014 AC-1: every review screen opens at its top, so the picture of the paper is seen before anyone says it matches (design review, 23 Dec 2026).
// Developer spec (not a protected one): 360x640 and 360x800, both looks, text at 100% and 200%. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, checkReady, openList, seedReviewWorld } from './support/review.ts';

const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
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
  console.log(`[top] ${where}: picture ${picture}% in the window, "Yes" ${yes}%`);
  if (percent === 100) expect(picture, `some of the picture ${where}`).toBeGreaterThan(0);
}

for (const calm of [false, true]) {
  for (const height of [640, 800]) {
    for (const percent of [100, 200]) {
      const name = `${calm ? 'Calm' : 'Standard'} 360x${height} ${percent}%`;
      test(`STORY-014 AC-1 ${name}: Start, each answer, Undo and Back open the screen at its top`, async ({ page }) => {
        requireEnv();
        const w = await seedReviewWorld(db(), { calm });
        await page.setViewportSize({ width: 360, height });
        await signInAs(page, w.fam.owner);
        await openList(page);
        if (percent === 200) await bigText(page);
        // the click scrolls down to the button first, as a thumb would
        await T(page, 'review-start').click();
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
        await T(page, 'review-check-back').click();
        await expect(T(page, 'review-list')).toBeVisible();
        await atTop(page, 'review-title', `${name} after Back`);
        await T(page, 'review-start').click();
        await checkReady(page);
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.goBack();
        await expect(T(page, 'review-list')).toBeVisible();
        await atTop(page, 'review-title', `${name} after the browser's Back`);
      });
    }
  }
}

for (const calm of [false, true]) {
  test(`STORY-014 AC-1 STORY-013 AC-8 ${calm ? 'Calm' : 'Standard'} 200%: "Check them" on Home opens the list at its top`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width: 360, height: 640 });
    await signInAs(page, w.fam.owner);
    await expect(T(page, 'review-card-check')).toBeVisible();
    await bigText(page);
    await T(page, 'review-card-check').click();
    await expect(T(page, 'review-list')).toBeVisible();
    await atTop(page, 'review-title', 'after Check them');
  });

  test(`STORY-014 AC-2 ${calm ? 'Calm' : 'Standard'} 360 px: "Undo" in the bar stays on one line`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width: 360, height: 640 });
    await signInAs(page, w.fam.owner);
    await openList(page);
    for (const percent of [100, 200]) {
      if (percent === 200) await bigText(page);
      await T(page, percent === 100 ? 'review-start' : 'review-yes').click();
      if (percent === 100) { await checkReady(page); await T(page, 'review-yes').click(); }
      await expect(T(page, 'review-undo')).toBeVisible();
      const lines = await T(page, 'review-undo').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
      expect(lines, `lines of "Undo" at ${percent}%`).toBe(1);
    }
  });
}
