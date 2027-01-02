// STORY-026 (developer test): a trend opens at the top of the page, and Back (on screen or the browser's) returns the list to the row that was pressed. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { expectTabState, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });
const SIZES = [{ width: 320, height: 568 }, { width: 1280, height: 800 }] as const;
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Presses `id` from where it sits at the bottom of the window, and comes back both ways. */
async function there(page: Page, id: string, arrived: () => Promise<void>, backId: string, at: string) {
  const row = page.getByTestId(id);
  await row.evaluate((e) => e.scrollIntoView({ block: 'end' }));
  const before = await scrollY(page);
  for (const way of ['the Back button', "the browser's Back"] as const) {
    await row.click();
    await arrived();
    await expect.poll(() => scrollY(page), { message: `${at} ${id}: opens at its top (list was at ${before})` }).toBe(0);
    await expect(page.getByTestId(backId), `${at} ${id}`).toBeInViewport();
    if (way === 'the Back button') await page.getByTestId(backId).click(); else await page.goBack();
    await expect(row, `${at} ${id}: ${way}`).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => Math.abs((await scrollY(page)) - before), { message: `${at} ${id}: ${way} returns to where the list was (${before})` }).toBeLessThanOrEqual(1);
  }
  return before;
}

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-026 ${look}: a trend opens at the top and Back returns to the pressed row, at 320x568 and 1280x800 (web)`, async ({ page }) => {
    test.setTimeout(240_000);
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    let scrolled = 0;
    for (const size of SIZES) {
      const at = `${look} ${size.width}x${size.height}`;
      await page.setViewportSize(size);
      await page.goto('/'); // a fresh visit: a reload of /trends would keep the history state of the last step
      await page.goto('/trends');
      await expectTabState(page, 'content');
      // the last row of the list: the one furthest down
      if (look === 'calm') {
        scrolled += await there(page, 'trends-more', () => expect(page.getByTestId('trends-all-title')).toBeInViewport(), 'trends-back', at);
        await page.getByTestId('trends-more').click();
      }
      const rows = page.locator('[data-testid^="trends-row-"][role="button"], button[data-testid^="trends-row-"]');
      await expect(rows.first()).toBeVisible();
      const last = (await rows.last().getAttribute('data-testid'))!;
      scrolled += await there(page, last, async () => { await expect(page.getByTestId('trend-title')).toBeVisible(); await expect(page.getByTestId('trend-loading')).toHaveCount(0); }, 'trend-back', at);
    }
    expect(scrolled, 'at least one list was scrolled, or this test shows nothing').toBeGreaterThan(0);
  });
}
